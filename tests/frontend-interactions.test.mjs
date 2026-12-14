import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

const localBrowsers = path.resolve('.cache', 'playwright');
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync(localBrowsers)) {
    process.env.PLAYWRIGHT_BROWSERS_PATH = localBrowsers;
}
const { chromium } = await import('playwright');

let browser;
let server;
let origin;

before(async () => {
    server = await createServer({ server: { host: '127.0.0.1', port: 0 } });
    await server.listen();
    origin = `http://127.0.0.1:${server.httpServer.address().port}`;
    browser = await chromium.launch();
});

after(async () => {
    await browser?.close();
    await server?.close();
});

async function withPage(run) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
        await page.route('**/*', (route) => {
            const url = new URL(route.request().url());
            if (url.origin === origin && !url.pathname.startsWith('/__api/')) return route.continue();
            return route.fulfill({ status: 200, json: {}, headers: { 'access-control-allow-origin': '*' } });
        });
        await run(page);
        assert.deepEqual(errors, []);
    } finally {
        await page.close();
    }
}

async function openPage(page, pathname) {
    await page.goto(origin + pathname, { waitUntil: 'commit', timeout: 30000 });
    await page.waitForFunction(() => document.documentElement.dataset.routeReady === 'true', undefined, {
        timeout: 60000,
    });
}

async function expectFocus(locator) {
    await locator.and(locator.page().locator(':focus')).waitFor({ state: 'attached' });
}

function makeSilentWave(seconds) {
    const sampleRate = 8000;
    const samples = Buffer.alloc(sampleRate * seconds * 2);
    const header = Buffer.alloc(44);
    header.write('RIFF', 0);
    header.writeUInt32LE(samples.length + 36, 4);
    header.write('WAVEfmt ', 8);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(1, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(sampleRate * 2, 28);
    header.writeUInt16LE(2, 32);
    header.writeUInt16LE(16, 34);
    header.write('data', 36);
    header.writeUInt32LE(samples.length, 40);
    return Buffer.concat([header, samples]);
}

void test('Keyboard Navigation Reaches Main Content, Tabs, and Dialogs', async () => {
    await withPage(async (page) => {
        await openPage(page, '/settings');
        await page.keyboard.press('Tab');
        const skip = page.getByRole('link', { name: 'Skip to Main Content' });
        await expectFocus(skip);
        await page.keyboard.press('Enter');
        await expectFocus(page.getByRole('main'));
        assert.equal(new URL(page.url()).pathname, '/settings');

        const appearance = page.getByRole('tab', { name: 'Appearance' });
        const interfaceTab = page.getByRole('tab', { name: 'Interface' });
        await appearance.focus();
        await page.keyboard.press('ArrowRight');
        await expectFocus(interfaceTab);
        assert.equal(await appearance.getAttribute('aria-selected'), 'true');
        await page.keyboard.press('Space');
        await page.getByRole('tabpanel', { name: 'Interface' }).waitFor();
        assert.equal(await interfaceTab.getAttribute('aria-selected'), 'true');
        assert.equal(await appearance.getAttribute('tabindex'), '-1');
        await page.keyboard.press('End');
        const system = page.getByRole('tab', { name: 'System' });
        await expectFocus(system);
        await page.keyboard.press('Enter');
        const panel = page.getByRole('tabpanel', { name: 'System' });
        await panel.waitFor();
        const analytics = panel.getByRole('checkbox', { name: 'Analytics' });
        await analytics.focus();
        const wasChecked = await analytics.isChecked();
        await page.keyboard.press('Space');
        assert.equal(await analytics.isChecked(), !wasChecked);
        const customize = panel.locator('#customize-shortcuts-btn');
        await customize.focus();
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('dialog', { name: /Shortcuts/ });
        await dialog.waitFor();
        await page.waitForFunction(() =>
            document.querySelector('#customize-shortcuts-modal').contains(document.activeElement)
        );
        await page.keyboard.press('Shift+Tab');
        await page.waitForFunction(() =>
            document.querySelector('#customize-shortcuts-modal').contains(document.activeElement)
        );
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await expectFocus(customize);

        const library = page.locator('.sidebar-nav a[href="/library"]');
        await library.focus();
        await page.keyboard.press('Enter');
        await expectFocus(page.getByRole('heading', { name: 'Library', exact: true }));
    });
});

void test('The Player Keeps Tooltips Visible on Hover and Handles Keyboard Volume', async () => {
    await withPage(async (page) => {
        await openPage(page, '/library');
        const queue = page.locator('#queue-btn');
        const tooltip = page.getByRole('tooltip', { name: 'Queue' });
        await queue.hover();
        await tooltip.waitFor();
        await tooltip.hover();
        assert.equal(await tooltip.isVisible(), true);
        await page.keyboard.press('Escape');
        await tooltip.waitFor({ state: 'hidden' });

        await queue.focus();
        await page.keyboard.press('Space');
        const panel = page.getByRole('region', { name: 'Queue' });
        await panel.waitFor();
        await expectFocus(panel.getByRole('heading', { name: 'Queue' }));
        const resize = panel.getByRole('separator', { name: 'Panel Width' });
        await resize.focus();
        const width = Number(await resize.getAttribute('aria-valuenow'));
        await page.keyboard.press('ArrowLeft');
        assert.equal(Number(await resize.getAttribute('aria-valuenow')), width + 24);
        await page.keyboard.press('Escape');
        await panel.waitFor({ state: 'hidden' });
        await expectFocus(queue);

        const volume = page.getByRole('slider', { name: 'Volume' });
        await volume.focus();
        await page.keyboard.press('End');
        await page.keyboard.press('ArrowLeft');
        assert.equal(await volume.getAttribute('aria-valuenow'), '95');
        assert.equal(await volume.getAttribute('aria-valuetext'), '95%');
        assert.equal(await page.evaluate(() => localStorage.getItem('volume')), '0.95');

        await page.locator('#audio-player').evaluate((audio, fixture) => {
            const bytes = Uint8Array.from(atob(fixture), (byte) => byte.charCodeAt(0));
            audio.src = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
        }, makeSilentWave(30).toString('base64'));
        const seek = page.getByRole('slider', { name: 'Playback Position' });
        await seek.and(page.locator('[aria-valuemax="30"]')).waitFor();
        await seek.focus();
        await page.keyboard.press('ArrowRight');
        assert.equal(await seek.getAttribute('aria-valuenow'), '5');
        await page.waitForFunction(() => document.getElementById('audio-player').currentTime === 5);
        await page.keyboard.press('End');
        await page.waitForFunction(() => document.getElementById('audio-player').currentTime === 30);

        await page.setViewportSize({ width: 375, height: 812 });
        const fullScreen = page.getByRole('button', { name: 'Full Screen', exact: true });
        await fullScreen.waitFor();
        await fullScreen.focus();
        await expectFocus(fullScreen);
    });
});

void test('A Saved Track Supports Selection, Artist Links, and a Keyboard Action Menu', async () => {
    await withPage(async (page) => {
        await openPage(page, '/library');
        await page.evaluate(async () => {
            const { db } = await import(new URL('/js/db.js', location.origin).href);
            const artist = { id: 42, name: 'Test Artist' };
            await db.toggleFavorite('track', {
                id: 12345,
                title: 'Test Track',
                duration: 180,
                artist,
                artists: [artist],
            });
        });
        await openPage(page, '/library');
        await page.getByRole('tab', { name: 'Liked Songs' }).press('Enter');
        const row = page.locator('.track-item').filter({ hasText: 'Test Track' });
        const selection = row.getByRole('button', { name: 'Select Test Track' });
        await selection.focus();
        await page.keyboard.press('Space');
        assert.equal(await selection.getAttribute('aria-pressed'), 'true');
        await page.keyboard.press('Space');
        assert.equal(await selection.getAttribute('aria-pressed'), 'false');
        assert.equal(await row.getByRole('link', { name: 'Test Artist' }).getAttribute('href'), '/artist/42');

        const more = row.getByRole('button', { name: 'More Options' });
        await more.focus();
        await page.keyboard.press('Enter');
        const menu = page.getByRole('menu', { name: 'Media Actions' });
        await expectFocus(menu.getByRole('menuitem', { name: 'Play Next' }));
        assert.equal(await more.getAttribute('aria-expanded'), 'true');
        await page.keyboard.press('ArrowDown');
        await expectFocus(menu.getByRole('menuitem', { name: 'Add to Queue' }));
        await page.keyboard.press('Escape');
        await menu.waitFor({ state: 'hidden' });
        assert.equal(await more.getAttribute('aria-expanded'), 'false');
        await expectFocus(more);
    });
});
