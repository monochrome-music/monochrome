import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { createServer } from 'vite';

const localBrowsers = path.resolve('.cache', 'playwright');
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync(localBrowsers)) {
    process.env.PLAYWRIGHT_BROWSERS_PATH = localBrowsers;
}
const { chromium } = await import('playwright');

let browser;
let server;
let origin;

const SAMPLE_TRACK = {
    id: 404,
    title: 'Instant Crush',
    duration: 337,
    trackNumber: 1,
    volumeNumber: 1,
    audioQuality: 'LOSSLESS',
    explicit: false,
    artist: { id: 202, name: 'Daft Punk' },
    artists: [{ id: 202, name: 'Daft Punk' }],
    album: { id: 101, title: 'Random Access Memories', cover: '11-22-33-44' },
};

const SAMPLE_ALBUM = {
    id: 101,
    title: 'Random Access Memories',
    releaseDate: '2013-05-17',
    numberOfTracks: 2,
    cover: '11-22-33-44',
    artist: { id: 202, name: 'Daft Punk' },
    artists: [{ id: 202, name: 'Daft Punk' }],
    items: [
        { item: SAMPLE_TRACK },
        { item: { ...SAMPLE_TRACK, id: 405, title: 'Giorgio by Moroder', trackNumber: 2 } },
    ],
};

const SAMPLE_ARTIST = {
    id: 202,
    name: 'Daft Punk',
    picture: '22-33-44-55',
    artistTypes: ['ARTIST'],
    albums: [SAMPLE_ALBUM],
    tracks: [SAMPLE_TRACK],
};

const SAMPLE_PLAYLIST = {
    uuid: '303',
    title: 'Electronic Essentials',
    description: 'Curated Electronic Hits',
    numberOfTracks: 2,
    squareImage: '33-44-55-66',
    creator: { name: 'Monochrome' },
    tracks: [SAMPLE_TRACK, { ...SAMPLE_TRACK, id: 405, title: 'Giorgio by Moroder' }],
};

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

/** A mono, 16-bit, 8 kHz WAV file without sound. */
function createSilentWav(seconds) {
    const size = seconds * 16000;
    const wav = Buffer.alloc(44 + size);
    wav.write('RIFF', 0);
    wav.writeUInt32LE(36 + size, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(8000, 24);
    wav.writeUInt32LE(16000, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(size, 40);
    return wav;
}

async function withMockedApp(run, { viewport = { width: 1440, height: 900 }, seedStorage = {} } = {}) {
    const page = await browser.newPage({ viewport, serviceWorkers: 'block' });
    page.setDefaultTimeout(12000);
    const pageErrors = [];
    const consoleErrors = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
        if (msg.type() === 'error') {
            const text = msg.text();
            if (!text.includes('ERR_FAILED') && !text.includes('net::')) {
                consoleErrors.push(text);
            }
        }
    });

    await page.addInitScript((seed) => {
        for (const [k, v] of Object.entries(seed)) {
            if (!localStorage.getItem(k)) localStorage.setItem(k, v);
        }
    }, seedStorage);

    await page.route('**/*', async (route) => {
        const reqUrl = route.request().url();
        const url = new URL(reqUrl);

        if (url.origin === origin && !url.pathname.startsWith('/__api/')) {
            return route.continue();
        }

        const headers = { 'access-control-allow-origin': '*' };
        if (route.request().resourceType() === 'script' || /\.(m?js)$/i.test(url.pathname)) {
            const cb = url.searchParams.get('callback');
            const safeCb = cb && /^[a-zA-Z_$][a-zA-Z0-9_$.]*$/.test(cb) ? `${cb}({});` : '/* mocked */';
            return route.fulfill({
                status: 200,
                headers: { ...headers, 'content-type': 'application/javascript; charset=utf-8' },
                body: safeCb,
            });
        }
        if (url.hostname === 'api.github.com' && url.pathname.includes('/git/trees/')) {
            return route.fulfill({
                status: 200,
                headers,
                json: { tree: [] },
            });
        }
        if (url.hostname === 'api.github.com' && url.pathname.includes('/releases/latest')) {
            const isMobile = url.pathname.includes('/mobile/');
            return route.fulfill({
                status: 200,
                headers,
                json: isMobile
                    ? {
                          tag_name: 'v2.4.0',
                          assets: [
                              {
                                  name: 'monochrome.apk',
                                  browser_download_url:
                                      'https://github.com/monochrome-music/mobile/releases/download/v2.4.0/monochrome.apk',
                                  size: 28000000,
                              },
                              {
                                  name: 'monochrome.ipa',
                                  browser_download_url:
                                      'https://github.com/monochrome-music/mobile/releases/download/v2.4.0/monochrome.ipa',
                                  size: 24000000,
                              },
                              {
                                  name: 'source.json',
                                  browser_download_url:
                                      'https://github.com/monochrome-music/mobile/releases/download/v2.4.0/source.json',
                                  size: 4096,
                              },
                          ],
                      }
                    : {
                          tag_name: 'v1.8.0',
                          assets: [
                              {
                                  name: 'monochrome-x64-setup.exe',
                                  browser_download_url:
                                      'https://github.com/monochrome-music/desktop-app/releases/download/v1.8.0/setup.exe',
                                  size: 75000000,
                              },
                              {
                                  name: 'monochrome.msi',
                                  browser_download_url:
                                      'https://github.com/monochrome-music/desktop-app/releases/download/v1.8.0/app.msi',
                                  size: 78000000,
                              },
                              {
                                  name: 'monochrome-aarch64.dmg',
                                  browser_download_url:
                                      'https://github.com/monochrome-music/desktop-app/releases/download/v1.8.0/app.dmg',
                                  size: 69000000,
                              },
                              {
                                  name: 'monochrome.AppImage',
                                  browser_download_url:
                                      'https://github.com/monochrome-music/desktop-app/releases/download/v1.8.0/app.AppImage',
                                  size: 92000000,
                              },
                              {
                                  name: 'monochrome.deb',
                                  browser_download_url:
                                      'https://github.com/monochrome-music/desktop-app/releases/download/v1.8.0/app.deb',
                                  size: 64000000,
                              },
                              {
                                  name: 'monochrome.rpm',
                                  browser_download_url:
                                      'https://github.com/monochrome-music/desktop-app/releases/download/v1.8.0/app.rpm',
                                  size: 65000000,
                              },
                          ],
                      },
            });
        }

        if (url.pathname.includes('/album/')) {
            return route.fulfill({
                status: 200,
                headers,
                json: { data: SAMPLE_ALBUM, album: SAMPLE_ALBUM, tracks: [SAMPLE_TRACK] },
            });
        }
        if (url.pathname.includes('/artist/')) {
            return route.fulfill({ status: 200, headers, json: SAMPLE_ARTIST });
        }
        if (url.pathname.includes('/playlist/')) {
            return route.fulfill({
                status: 200,
                headers,
                json: { playlist: SAMPLE_PLAYLIST, items: SAMPLE_PLAYLIST.tracks.map((t) => ({ item: t })) },
            });
        }
        if (url.pathname.includes('/explore')) {
            const makeRelease = (idx) => ({
                ...SAMPLE_ALBUM,
                id: 100 + idx,
                releaseId: String(100 + idx),
            });
            const makeTrack = (idx) => ({
                ...SAMPLE_TRACK,
                id: 400 + idx,
                trackId: String(400 + idx),
                releaseId: String(100 + idx),
            });
            return route.fulfill({
                status: 200,
                headers,
                json: {
                    complete: true,
                    newAlbums: Array.from({ length: 6 }, (_, i) => makeRelease(i + 1)),
                    albums: Array.from({ length: 6 }, (_, i) => makeRelease(i + 10)),
                    tracks: Array.from({ length: 6 }, (_, i) => makeTrack(i + 1)),
                },
            });
        }
        if (url.pathname.includes('/track/') || url.pathname.includes('/info/')) {
            return route.fulfill({ status: 200, headers, json: { data: SAMPLE_TRACK } });
        }
        if (url.pathname.includes('/search/')) {
            return route.fulfill({
                status: 200,
                headers,
                json: {
                    tracks: { items: [SAMPLE_TRACK], totalNumberOfItems: 1 },
                    albums: { items: [SAMPLE_ALBUM], totalNumberOfItems: 1 },
                    artists: { items: [SAMPLE_ARTIST], totalNumberOfItems: 1 },
                    playlists: { items: [SAMPLE_PLAYLIST], totalNumberOfItems: 1 },
                },
            });
        }
        if (url.pathname.includes('artists.csv')) {
            return route.fulfill({
                status: 200,
                headers: { ...headers, 'content-type': 'text/csv' },
                body: 'name,url\n',
            });
        }
        return route.fulfill({ status: 200, headers, json: {} });
    });

    try {
        await run(page);
        assert.deepEqual(pageErrors, [], `Unexpected pageerror(s): ${pageErrors.join(' | ')}`);
        assert.deepEqual(consoleErrors, [], `Unexpected console.error(s): ${consoleErrors.join(' | ')}`);
    } finally {
        await page.close();
    }
}

async function openRoute(page, pathname) {
    await page.goto(origin + pathname, { waitUntil: 'commit', timeout: 30000 });
    await page.waitForFunction(
        () =>
            document.documentElement.dataset.appReady === 'true' &&
            document.documentElement.dataset.routeReady === 'true',
        undefined,
        { timeout: 60000 }
    );
}

async function assertNoLayoutDefects(page, label) {
    const report = await page.evaluate(() => {
        const overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
        const squished = [];
        for (const row of document.querySelectorAll('.page.active .setting-item')) {
            if (!row.checkVisibility()) continue;
            const info = row.querySelector(':scope > .info');
            if (info && info.getBoundingClientRect().width < 80) {
                squished.push(info.textContent?.trim()?.slice(0, 40) || row.id || 'setting-item');
            }
        }
        const stackedButtons = [];
        for (const btn of document.querySelectorAll('.page.active :is(button, a):is(.btn-primary, .btn-secondary)')) {
            if (!btn.checkVisibility()) continue;
            const svg = btn.querySelector('svg');
            const span = btn.querySelector('span');
            if (svg && span) {
                const sr = svg.getBoundingClientRect();
                const tr = span.getBoundingClientRect();
                if (sr.height > 0 && tr.height > 0 && sr.bottom <= tr.top + 1) {
                    stackedButtons.push(btn.id || span.textContent?.trim());
                }
            }
        }
        return { overflowX, squished, stackedButtons };
    });
    assert.equal(report.overflowX, false, `[${label}] horizontal overflow detected`);
    assert.deepEqual(report.squished, [], `[${label}] squished setting labels: ${report.squished.join(', ')}`);
    assert.deepEqual(
        report.stackedButtons,
        [],
        `[${label}] icon stacked above text: ${report.stackedButtons.join(', ')}`
    );
}

await describe('Frontend Exhaustive E2E Suite', async () => {
    await test('Fixes all 3 reported visual/functional regressions (Device Name, Blocked Buttons, Get the App)', async () => {
        await withMockedApp(
            async (page) => {
                // 1. Settings -> Audio -> #connect-device-name does not squish label
                await openRoute(page, '/settings');
                await page.locator('#settings-tab-audio-trigger').click();
                await page.locator('#connect-device-name').waitFor({ state: 'visible' });
                const deviceStats = await page.evaluate(() => {
                    const input = document.getElementById('connect-device-name');
                    const info = input.closest('.setting-item').querySelector('.info');
                    return {
                        inputWidth: Math.round(input.getBoundingClientRect().width),
                        infoWidth: Math.round(info.getBoundingClientRect().width),
                        infoHeight: Math.round(info.getBoundingClientRect().height),
                    };
                });
                assert.ok(deviceStats.inputWidth <= 340, `Expected <=340px input width, got ${deviceStats.inputWidth}`);
                assert.ok(deviceStats.infoWidth >= 200, `Expected >=200px label width, got ${deviceStats.infoWidth}`);
                assert.ok(deviceStats.infoHeight < 120, `Expected normal label height, got ${deviceStats.infoHeight}`);

                // 2. Settings -> System -> Blocked Content Manage & Clear All keep icons and inline-flex layout
                await page.locator('#settings-tab-system-trigger').click();
                const blockedState = await page.evaluate(() => {
                    const manage = document.getElementById('manage-blocked-btn');
                    const clearAll = document.getElementById('clear-all-blocked-btn');
                    return {
                        manageHasSvg: Boolean(manage.querySelector('svg')),
                        clearAllDisplay: getComputedStyle(clearAll).display,
                        clearAllHasSvg: Boolean(clearAll.querySelector('svg')),
                    };
                });
                assert.equal(blockedState.manageHasSvg, true);
                assert.equal(blockedState.clearAllHasSvg, true);
                assert.ok(blockedState.clearAllDisplay === 'flex' || blockedState.clearAllDisplay === 'inline-flex');
                await assertNoLayoutDefects(page, 'settings-system-blocked');

                // 3. Settings -> Scrobbling Connect buttons preserve icons
                await page.locator('#settings-tab-scrobbling-trigger').click();
                for (const id of ['lastfm-connect-btn', 'sonosphere-connect-btn', 'librefm-connect-btn']) {
                    const hasSvg = await page.locator(`#${id} svg`).count();
                    assert.equal(hasSvg, 1, `Expected #${id} to preserve its SVG icon`);
                }

                // 4. About -> Get the App (/download) layout, icons, and recommendations
                await openRoute(page, '/about');
                await page.locator('a.row-link[href="/download"]').click();
                await page
                    .locator('#page-download.active .app-download-actions a')
                    .first()
                    .waitFor({ state: 'visible' });
                const downloadAudit = await page.evaluate(() => {
                    const cards = [...document.querySelectorAll('#page-download .app-download-card')];
                    return cards.map((c) => {
                        const actionsBox = c.querySelector('.app-download-actions').getBoundingClientRect();
                        const primary = c.querySelector('.app-download-actions a:first-child');
                        return {
                            platform: c.dataset.platform,
                            primaryWidthRatio: primary ? primary.getBoundingClientRect().width / actionsBox.width : 0,
                            svgCount: c.querySelectorAll('.app-download-actions a svg').length,
                        };
                    });
                });
                assert.equal(downloadAudit.length, 5);
                for (const item of downloadAudit) {
                    assert.ok(
                        item.primaryWidthRatio > 0.9,
                        `Primary download link on ${item.platform} should span card width`
                    );
                    assert.ok(item.svgCount >= 1, `Download button on ${item.platform} should include icon`);
                }
                await assertNoLayoutDefects(page, 'download-page');
            },
            {
                seedStorage: {
                    'monochrome-blocked-content': JSON.stringify({
                        artists: [{ id: '999', name: 'Blocked Artist' }],
                        albums: [],
                        tracks: [],
                    }),
                },
            }
        );
    });

    await test('Exhaustively traverses every route, tab, modal, menu, command palette, panels, and fullscreen view', async () => {
        await withMockedApp(async (page) => {
            const routes = [
                '/',
                '/discover',
                '/genre/132',
                '/stats',
                '/search',
                '/search/daft%20punk',
                '/library',
                '/recent',
                '/podcasts',
                '/unreleased',
                '/parties',
                '/settings',
                '/about',
                '/download',
                '/account',
                '/donate',
                '/album/101',
                '/artist/202',
                '/playlist/303',
                '/track/404',
                '/does-not-exist-404',
            ];

            for (const route of routes) {
                await openRoute(page, route);
                await assertNoLayoutDefects(page, `route:${route}`);
            }

            // Donate page: hidden #donate-coin select must not spawn duplicate .mono-select trigger
            await openRoute(page, '/donate');
            assert.equal(await page.locator('#donate-coin-picker').isVisible(), true);
            assert.equal(await page.locator('.dn-field .mono-select').count(), 0);
            await page.locator('.dn-method[data-method="card"]').click();
            await page.locator('.dn-panel[data-panel="card"].active').waitFor();

            // Search tabs
            await openRoute(page, '/search/daft%20punk');
            for (const tab of ['tracks', 'albums', 'artists', 'playlists', 'podcasts']) {
                await page.locator(`#search-tab-${tab}-trigger`).click();
                assert.equal(await page.locator(`#search-tab-${tab}`).isVisible(), true);
            }

            // Library create menu + Playlist modal + Folder modal
            await openRoute(page, '/library');
            for (const tab of ['playlists', 'tracks', 'albums', 'artists', 'local']) {
                await page.locator(`#library-tab-${tab}-trigger`).click();
                assert.equal(await page.locator(`#library-tab-${tab}`).isVisible(), true);
            }
            await page.locator('#library-create-btn').click();
            await page.locator('#create-playlist-btn').click();
            await page.locator('#playlist-modal.active').waitFor();
            await page.locator('#playlist-modal-cancel').click();
            await page.locator('#playlist-modal.active').waitFor({ state: 'hidden' });

            // Settings search & all 7 tabs + theme switcher + custom select
            await openRoute(page, '/settings');
            for (const tab of ['appearance', 'interface', 'audio', 'scrobbling', 'downloads', 'instances', 'system']) {
                await page.locator(`#settings-tab-${tab}-trigger`).click();
                await page.locator(`#settings-tab-${tab}.active`).waitFor();
                await assertNoLayoutDefects(page, `settings-tab:${tab}`);
            }
            await page.locator('#settings-tab-appearance-trigger').click();
            await page.locator('.theme-option[data-theme="white"]').click();
            assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), 'white');
            await page.locator('.theme-option[data-theme="monochrome"]:not([data-look])').click();

            // One click on a look changes everything, and each switch still works on its own
            const rootState = () =>
                page.evaluate(() => ({
                    theme: document.documentElement.dataset.theme,
                    isRounded: document.documentElement.classList.contains('rounded-corners'),
                    isGlass: document.documentElement.classList.contains('liquid-glass'),
                    isMono: document.documentElement.classList.contains('mono-artwork'),
                }));
            await page.locator('.theme-option[data-theme="apple-music"][data-look]').click();
            assert.deepEqual(await rootState(), {
                theme: 'apple-music',
                isRounded: true,
                isGlass: true,
                isMono: false,
            });
            assert.equal(await page.locator('#liquid-glass-toggle').isChecked(), true);
            await assertNoLayoutDefects(page, 'settings-tab:liquid-glass');
            await page.locator('.toggle-switch:has(#liquid-glass-toggle)').click();
            await page.locator('.toggle-switch:has(#rounded-corners-toggle)').click();
            assert.deepEqual(await rootState(), {
                theme: 'apple-music',
                isRounded: false,
                isGlass: false,
                isMono: false,
            });
            await page.locator('.theme-option[data-theme="custom"]').click();
            assert.equal(await page.locator('#custom-theme-editor').isVisible(), true);
            assert.equal(await page.locator('#custom-theme-editor input[type="color"]').count(), 2);
            await page.locator('.theme-option[data-theme="monochrome"][data-look]').click();
            await page.locator('#open-theme-store-btn').click();
            await page.locator('#theme-store-modal.active').waitFor();
            await page.keyboard.press('Escape');

            // Command Palette (Ctrl+K)
            await page.keyboard.press('Control+k');
            await page.locator('#command-palette-overlay').waitFor({ state: 'visible' });
            await page.locator('#command-palette-input').fill('Settings');
            await page.keyboard.press('Escape');
            await page.locator('#command-palette-overlay').waitFor({ state: 'hidden' });

            // Fullscreen player (active track in queue seeded cleanly)
            await withMockedApp(
                async (fsPage) => {
                    await openRoute(fsPage, '/');
                    await fsPage.locator('#queue-btn').click();
                    await fsPage.getByRole('region', { name: 'Queue' }).waitFor({ state: 'visible' });
                    await fsPage.keyboard.press('Escape');
                    await fsPage.getByRole('region', { name: 'Queue' }).waitFor({ state: 'hidden' });
                    await fsPage.locator('#studio-btn').click();
                    const studio = fsPage.getByRole('region', { name: 'Studio' });
                    await studio.getByRole('button', { name: 'Lower Voice' }).click();
                    assert.equal(await studio.getByLabel('Pitch', { exact: true }).inputValue(), '-4');
                    await studio.getByRole('button', { name: 'Original' }).click();
                    assert.equal(await studio.getByLabel('Pitch', { exact: true }).inputValue(), '0');
                    await fsPage.keyboard.press('Escape');
                    await studio.waitFor({ state: 'hidden' });
                    await fsPage.locator('#sleep-timer-btn').click();
                    await fsPage.locator('#sleep-timer-modal.active').waitFor();
                    await fsPage.keyboard.press('Escape');
                    await fsPage.locator('#sleep-timer-modal.active').waitFor({ state: 'hidden' });
                    await fsPage.locator('#now-playing-fullscreen-btn').click();
                    await fsPage.locator('#fullscreen-cover-overlay').waitFor({ state: 'visible' });
                    // Late content can move the button away from the pointer, so hover again until the page settles
                    const shuffleTooltip = fsPage.getByRole('tooltip', { name: 'Shuffle' });
                    for (let attempt = 0; attempt < 8 && !(await shuffleTooltip.isVisible()); attempt++) {
                        await fsPage.mouse.move(0, 0);
                        await fsPage.locator('#fs-shuffle-btn').hover();
                        await fsPage.waitForTimeout(1000);
                    }
                    assert.ok(await shuffleTooltip.isVisible(), 'Shuffle shows its tooltip in full screen');
                    await fsPage.locator('#close-fullscreen-cover-btn').click();
                    await fsPage.locator('#fullscreen-cover-overlay').waitFor({ state: 'hidden' });
                    await fsPage.keyboard.press('f');
                    await fsPage.locator('#fullscreen-cover-overlay').waitFor({ state: 'visible' });
                    await fsPage.keyboard.press('f');
                    await fsPage.locator('#fullscreen-cover-overlay').waitFor({ state: 'hidden' });
                },
                {
                    seedStorage: {
                        'epilepsy-warning-dismissed': 'true',
                        'monochrome-queue': JSON.stringify({
                            queue: [SAMPLE_TRACK],
                            shuffledQueue: [],
                            originalQueueBeforeShuffle: [],
                            currentQueueIndex: 0,
                            shuffleActive: false,
                            repeatMode: 0,
                        }),
                    },
                }
            );

            // Tooltip verification: concise Title + Shortcut badge, no descriptions, no obvious controls
            await openRoute(page, '/library');
            const queueBtn = page.locator('#queue-btn');
            await queueBtn.hover();
            const tip = page.getByRole('tooltip', { name: 'Queue' });
            await tip.waitFor({ state: 'visible' });
            const tipStructure = await page.evaluate(() => {
                const el = document.getElementById('mono-tooltip');
                const btnRect = document.getElementById('queue-btn').getBoundingClientRect();
                const tipRect = el.getBoundingClientRect();
                return {
                    title: el.querySelector('.mono-tooltip-title')?.textContent?.trim(),
                    description: el.querySelector('.mono-tooltip-description')?.textContent?.trim() ?? null,
                    shortcut: el.querySelector('.mono-tooltip-shortcut kbd')?.textContent?.trim(),
                    placement: el.dataset.placement,
                    transitionProperty: getComputedStyle(el).transitionProperty,
                    tipCenterX: tipRect.left + tipRect.width / 2,
                    btnCenterX: btnRect.left + btnRect.width / 2,
                    gapY: btnRect.top - tipRect.bottom,
                };
            });
            assert.equal(tipStructure.title, 'Queue');
            assert.equal(tipStructure.description, null);
            assert.equal(tipStructure.shortcut, 'Q');
            assert.ok(tipStructure.placement === 'top' || tipStructure.placement === 'bottom');
            assert.equal(tipStructure.transitionProperty.includes('transform'), false);
            assert.ok(Math.abs(tipStructure.tipCenterX - tipStructure.btnCenterX) <= 32);
            await page.keyboard.press('Escape');
            await tip.waitFor({ state: 'hidden' });

            // Expanded sidebar link should not show a tooltip; collapsed sidebar link should
            await page.locator('#sidebar-nav-home a').hover();
            await page.waitForTimeout(550);
            assert.equal(await page.locator('#mono-tooltip[data-open]').count(), 0);
            await page.locator('#sidebar-toggle').click();
            await page.locator('#sidebar-nav-home a').hover();
            await page.getByRole('tooltip', { name: 'Home' }).waitFor({ state: 'visible' });
            await page.locator('#sidebar-toggle').click();

            // Responsive mobile 375px layout check
            await page.setViewportSize({ width: 375, height: 812 });
            await openRoute(page, '/settings');
            await assertNoLayoutDefects(page, 'mobile-settings');
            await openRoute(page, '/download');
            await assertNoLayoutDefects(page, 'mobile-download');
            await openRoute(page, '/about');
            await assertNoLayoutDefects(page, 'mobile-about');
        });
    });

    await test('Local library: import a folder, open its album, play a file, and find it in search', async () => {
        const folder = await mkdtemp(path.join(os.tmpdir(), 'local-library-'));
        await mkdir(path.join(folder, 'Quiet Album'));
        for (const name of ['01 Opening Tone.wav', '02 Closing Tone.wav']) {
            await writeFile(path.join(folder, 'Quiet Album', name), createSilentWav(3));
        }
        try {
            await withMockedApp(async (page) => {
                await page.addInitScript(() => delete window.showDirectoryPicker);
                await openRoute(page, '/library');
                await page.locator('#library-tab-local-trigger').click();
                const chooser = page.waitForEvent('filechooser');
                await page.getByRole('button', { name: 'Add Music Folder' }).click();
                await (await chooser).setFiles(folder);

                await page.locator('#local-files-content').getByRole('link', { name: 'Quiet Album' }).click();
                const rows = page.locator('#album-detail-tracklist .track-item');
                await rows.nth(1).waitFor();
                assert.equal(await rows.count(), 2);
                assert.equal(await page.locator('#download-album-btn').isVisible(), false);
                await assertNoLayoutDefects(page, 'local-album');

                // The list can be sorted and filtered from one button
                await page
                    .locator('#album-detail-tracklist-controls')
                    .getByRole('button', { name: 'Sort and Filter' })
                    .click();
                await page.getByRole('button', { name: 'Sort Descending' }).click();
                await rows.first().getByText('Closing Tone').waitFor();
                await page.getByRole('button', { name: 'Sort Ascending' }).click();
                await page.getByRole('searchbox', { name: 'Filter Tracks' }).fill('closing');
                await page.waitForFunction(
                    () => document.querySelectorAll('#album-detail-tracklist .track-item').length === 1
                );
                await page.getByRole('searchbox', { name: 'Filter Tracks' }).fill('');
                await rows.nth(1).waitFor();

                await rows.first().getByRole('button', { name: 'Play Opening Tone' }).click();
                await page.waitForFunction(() => document.querySelector('#audio-player').currentTime > 0.2);
                await rows.first().hover();
                await rows.first().getByRole('button', { name: 'More Options' }).click();
                await page.locator('#context-menu [data-action="play-next"]').waitFor({ state: 'visible' });
                assert.equal(await page.locator('#context-menu [data-action="download"]').isVisible(), false);
                await page.keyboard.press('Escape');

                await page.locator('#search-input').fill('closing');
                await page.keyboard.press('Enter');
                await page.locator('#search-local-container').getByText('Closing Tone').waitFor();

                // The palette opens tabs by name, finds music on the device, and gives the focus back
                await page.locator('#command-palette-btn').click();
                await page.locator('#command-palette-input').fill('local');
                await page.keyboard.press('Enter');
                await page.locator('#library-tab-local.active').waitFor();
                assert.equal(new URL(page.url()).pathname, '/library');
                await page.keyboard.press('Control+k');
                await page.locator('#command-palette-input').fill('quiet album');
                await page
                    .getByRole('option', { name: /Quiet Album/ })
                    .first()
                    .waitFor();
                await page.keyboard.press('Control+k');
                await page.locator('#command-palette-overlay').waitFor({ state: 'hidden' });

                // Pages have keys of their own
                await page.locator('#main-content').focus();
                await page.keyboard.press('8');
                await page.waitForURL('**/recent');
                await page.keyboard.press('7');
                await page.locator('#library-tab-local.active').waitFor();
                await page.keyboard.press('Shift+?');
                await page.locator('#customize-shortcuts-modal.active').waitFor();
            });
        } finally {
            await rm(folder, { recursive: true, force: true });
        }
    });
});
