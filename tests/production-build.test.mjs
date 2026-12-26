/**
 * Purpose: opens the finished build under its real security headers and fails when the policy blocks part of the app.
 * Inputs: dist/ from npm run build. Outside requests get empty answers.
 * Run: npm run build && npm run test:build
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { preview } from 'vite';

const localBrowsers = path.resolve('.cache', 'playwright');
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync(localBrowsers)) {
    process.env.PLAYWRIGHT_BROWSERS_PATH = localBrowsers;
}
const { chromium } = await import('playwright');

let browser;
let server;
let origin;

await describe('Production build under its security headers', async () => {
    before(async () => {
        assert.ok(existsSync('dist/index.html'), 'Run npm run build first.');
        server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
        origin = `http://127.0.0.1:${server.httpServer.address().port}`;
        browser = await chromium.launch();
    });

    after(async () => {
        await browser?.close();
        await server?.close();
    });

    async function openApp(run) {
        const page = await browser.newPage({ serviceWorkers: 'block' });
        page.setDefaultTimeout(20000);
        try {
            await page.route(
                (url) => url.origin !== origin,
                (route) =>
                    route.fulfill({
                        status: 200,
                        contentType: route.request().resourceType() === 'stylesheet' ? 'text/css' : 'text/javascript',
                        body: '',
                        headers: { 'access-control-allow-origin': '*' },
                    })
            );
            await page.addInitScript(() => {
                window.blockedByPolicy = [];
                document.addEventListener('securitypolicyviolation', (event) =>
                    window.blockedByPolicy.push(`${event.effectiveDirective}: ${event.blockedURI}`)
                );
            });
            await page.goto(origin);
            await page.locator('#page-home.active').waitFor();
            await run(page);
            assert.deepEqual(await page.evaluate(() => window.blockedByPolicy), []);
        } finally {
            await page.close();
        }
    }

    await test('the app starts, applies its theme, and loads its fonts under the policy', () =>
        openApp(async (page) => {
            await page.waitForFunction(() => document.documentElement.hasAttribute('data-theme'));
            await page.waitForFunction(() =>
                [...document.querySelectorAll('[data-late-styles]')].every((link) => link.media === 'all')
            );
        }));

    await test('scripts of the playback check, audio conversion, and the visualizer may run', () =>
        openApp(async (page) => {
            await page.evaluate(async () => {
                const load = (src) =>
                    new Promise((resolve, reject) => {
                        const script = document.createElement('script');
                        Object.assign(script, { src, onload: resolve, onerror: () => reject(new Error(src)) });
                        document.head.append(script);
                    });
                await load('https://challenges.cloudflare.com/turnstile/v0/api.js');
                await load(URL.createObjectURL(new Blob([''], { type: 'text/javascript' })));
                // eslint-disable-next-line @typescript-eslint/no-implied-eval -- the visualizer needs exactly this
                new Function('return 1')();
            });
        }));

    await test('an injected inline script and an unknown script host stay blocked', () =>
        openApp(async (page) => {
            await page.evaluate(async () => {
                const inline = document.createElement('script');
                inline.textContent = 'window.injected = true';
                document.head.append(inline);
                document.body.insertAdjacentHTML('beforeend', '<img src="data:," onerror="window.injected = true">');
                const remote = document.createElement('script');
                await new Promise((resolve) => {
                    Object.assign(remote, { src: 'https://evil.example/a.js', onload: resolve, onerror: resolve });
                    document.head.append(remote);
                });
            });
            await page.waitForFunction(() => window.blockedByPolicy.length >= 3);
            assert.equal(await page.evaluate(() => window.injected), undefined);
            assert.deepEqual(await page.evaluate(() => window.blockedByPolicy.splice(0).sort()), [
                'script-src-attr: inline',
                'script-src-elem: https://evil.example/a.js',
                'script-src-elem: inline',
            ]);
        }));

    await test('the build carries headers for Cloudflare Pages and lets the desktop app frame the challenge', () => {
        const headers = readFileSync('dist/_headers', 'utf8');
        assert.match(headers, /^\/\*\n(?: {2}.+\n)*? {2}X-Frame-Options: DENY\n/);
        assert.match(headers, /\n\/challenge\*\n {2}! X-Frame-Options\n {2}! Content-Security-Policy\n$/);
        for (const line of headers.split('\n')) assert.ok(line.length < 2000);
    });
});
