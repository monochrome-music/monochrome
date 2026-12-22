/**
 * Purpose: Capture viewport-only screenshots (and optional review-loop blur/grayscale/full-page captures) of the running app across routes, widths, and themes.
 * Inputs: CLI flags --url <url> --widths <comma-list> --themes <comma-list> --out <dir> --routes <comma-list> [--review-dir <dir>], or --gallery <dir> for Home in every built-in theme.
 * Outputs: PNG files named <screen>-<width>px-<theme>.png inside the output directory.
 *          With --gallery: home-<theme>.png files, 1440px wide, one per theme offered in Settings.
 * Run: node scripts/capture_screenshots.mjs --url http://127.0.0.1:4173 --widths 375,768,1440 --themes light,dark --out docs/screenshots
 */

import fs from 'node:fs/promises';
import path from 'node:path';

if (!process.env.PLAYWRIGHT_BROWSERS_PATH) {
    process.env.PLAYWRIGHT_BROWSERS_PATH = path.resolve('.cache', 'playwright');
}

const { chromium } = await import('playwright');

const VIEWPORT_HEIGHTS = {
    375: 812,
    768: 1024,
    1440: 900,
};

const DEFAULT_ROUTES = [
    { name: 'home', path: '/' },
    { name: 'search', path: '/search' },
    { name: 'library', path: '/library' },
    { name: 'settings', path: '/settings' },
    { name: 'parties', path: '/parties' },
];

function parseArgs(argv) {
    const args = {
        url: 'http://127.0.0.1:4173',
        widths: [375, 768, 1440],
        themes: ['light', 'dark'],
        out: 'docs/screenshots',
        routes: DEFAULT_ROUTES,
        reviewDir: '',
        gallery: '',
    };

    for (let i = 0; i < argv.length; i += 1) {
        const key = argv[i];
        const val = argv[i + 1];
        if (!val) continue;
        if (key === '--url') {
            args.url = val.replace(/\/$/, '');
            i += 1;
        } else if (key === '--widths') {
            args.widths = val
                .split(',')
                .map((s) => Number.parseInt(s.trim(), 10))
                .filter((n) => Number.isFinite(n) && n > 0);
            i += 1;
        } else if (key === '--themes') {
            args.themes = val
                .split(',')
                .map((s) => s.trim().toLowerCase())
                .filter((t) => t === 'light' || t === 'dark');
            i += 1;
        } else if (key === '--out') {
            args.out = val;
            i += 1;
        } else if (key === '--routes') {
            args.routes = val.split(',').map((entry) => {
                const trimmed = entry.trim();
                const [name, routePath] = trimmed.includes('=') ? trimmed.split('=') : [trimmed, `/${trimmed}`];
                return {
                    name: name.replace(/[^a-z0-9-]/gi, '-').toLowerCase() || 'home',
                    path: routePath.startsWith('/') ? routePath : `/${routePath}`,
                };
            });
            i += 1;
        } else if (key === '--gallery') {
            args.gallery = val;
            i += 1;
        } else if (key === '--review-dir') {
            args.reviewDir = val;
            i += 1;
        }
    }
    return args;
}

function getViewportHeight(width) {
    return VIEWPORT_HEIGHTS[width] ?? 900;
}

async function applyThemeBeforeLoad(context, theme) {
    const appTheme = theme === 'light' ? 'white' : 'monochrome';
    await context.addInitScript((selectedTheme) => {
        try {
            localStorage.setItem('monochrome-theme', selectedTheme);
        } catch {
            // Ignore storage errors in restricted frames.
        }
    }, appTheme);
}

async function waitForPageReady(page) {
    await page.waitForLoadState('domcontentloaded');
    await page
        .waitForFunction(
            () =>
                document.documentElement.dataset.appReady === 'true' &&
                document.documentElement.dataset.routeReady === 'true',
            { timeout: 10000 }
        )
        .catch(() => {});
    await page
        .waitForFunction(() => document.querySelectorAll('.skeleton').length === 0, { timeout: 2500 })
        .catch(() => {});
    await page
        .waitForFunction(
            () =>
                [...document.images].every(
                    (img) => img.complete || img.getBoundingClientRect().top > innerHeight || !img.checkVisibility()
                ),
            { timeout: 8000 }
        )
        .catch(() => {});
    await page.evaluate(async () => {
        if (document.fonts?.ready) {
            await document.fonts.ready;
        }
    });
    await page.waitForTimeout(350);
}

/** Saves Home in every theme of the theme picker. System and Custom are left out, because they depend on the person. */
async function captureGallery({ url, gallery }) {
    await fs.mkdir(gallery, { recursive: true });
    const browser = await chromium.launch({ headless: true });
    const openHome = async () => {
        const context = await browser.newContext({
            viewport: { width: 1440, height: 900 },
            // The Monochrome look follows the system, and its main form is black
            colorScheme: 'dark',
        });
        const page = await context.newPage();
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await waitForPageReady(page);
        return page;
    };
    const capture = async (page, theme) => {
        await page.evaluate((name) => {
            const press = (selector) => document.querySelector(`#theme-picker .theme-option${selector}`).click();
            // A color theme keeps the shape and artwork of the last look, so start from the default look
            press('[data-theme="monochrome"][data-look]');
            press(`[data-theme="${name}"]`);
        }, theme);
        await waitForPageReady(page);
        await page.waitForTimeout(500);
        await page.screenshot({ path: path.join(gallery, `home-${theme}.png`) });
    };

    try {
        const page = await openHome();
        const themes = await page.evaluate(() => [
            ...new Set(
                [...document.querySelectorAll('#theme-picker .theme-option')].map(({ dataset }) => dataset.theme)
            ),
        ]);
        await page.context().close();
        const queue = themes.filter((theme) => !['system', 'custom'].includes(theme));
        const count = queue.length;
        const captureNext = async () => {
            const worker = await openHome();
            while (queue.length) await capture(worker, queue.shift());
        };
        await Promise.all([captureNext(), captureNext(), captureNext()]);
        console.log(`Captured Home in ${count} themes in ${gallery}.`);
    } finally {
        await browser.close();
    }
}

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.gallery) {
        await captureGallery(opts);
        return;
    }
    await fs.mkdir(opts.out, { recursive: true });
    if (opts.reviewDir) {
        await fs.mkdir(opts.reviewDir, { recursive: true });
    }

    const browser = await chromium.launch({ headless: true });
    const captured = [];

    try {
        for (const theme of opts.themes) {
            for (const width of opts.widths) {
                const height = getViewportHeight(width);
                const context = await browser.newContext({
                    viewport: { width, height },
                    deviceScaleFactor: 2,
                    colorScheme: theme,
                });
                await applyThemeBeforeLoad(context, theme);

                const page = await context.newPage();
                const consoleErrors = [];
                page.on('pageerror', (err) => consoleErrors.push(err.message));
                page.on('console', (msg) => {
                    if (msg.type() === 'error') {
                        consoleErrors.push(msg.text());
                    }
                });

                for (const route of opts.routes) {
                    const targetUrl = `${opts.url}${route.path}`;
                    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
                    await waitForPageReady(page);

                    const filename = `${route.name}-${width}px-${theme}.png`;
                    const outPath = path.join(opts.out, filename);
                    await page.screenshot({ path: outPath, fullPage: false });
                    captured.push({ file: outPath, errors: consoleErrors.length });

                    if (opts.reviewDir) {
                        await page.screenshot({
                            path: path.join(opts.reviewDir, `${route.name}-${width}px-${theme}-full.png`),
                            fullPage: true,
                        });
                        if (width === 1440 && route.name === 'home') {
                            await page.evaluate(() => {
                                document.documentElement.style.filter = 'blur(6px)';
                            });
                            await page.screenshot({
                                path: path.join(opts.reviewDir, `${route.name}-${width}px-${theme}-blur.png`),
                                fullPage: false,
                            });
                            await page.evaluate(() => {
                                document.documentElement.style.filter = 'grayscale(100%)';
                            });
                            await page.screenshot({
                                path: path.join(opts.reviewDir, `${route.name}-${width}px-${theme}-grayscale.png`),
                                fullPage: false,
                            });
                            await page.evaluate(() => {
                                document.documentElement.style.filter = '';
                            });
                        }
                    }
                }

                await context.close();
            }
        }
    } finally {
        await browser.close();
    }

    console.log(`Captured ${captured.length} viewport screenshots in ${opts.out}.`);
}

main().catch((err) => {
    console.error(`Screenshot capture failed: ${err.message}`);
    process.exit(1);
});
