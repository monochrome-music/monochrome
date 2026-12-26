/**
 * Purpose: Make the pictures of the README from the running app, with generated demo songs, covers, and lyrics.
 * Inputs: --out <dir> for the finished pictures (default docs/brand). Needs the network once for the web fonts.
 * Outputs: hero.png, studio.png, lyrics.png, library.png, and looks.png. Raw captures go to .agent-local/output/readme.
 * Run: node scripts/capture_readme_art.mjs
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'vite';

process.env.PLAYWRIGHT_BROWSERS_PATH ||= path.resolve('.cache', 'playwright');
const { chromium } = await import('playwright');

const outIndex = process.argv.indexOf('--out');
const OUT = path.resolve(outIndex > 0 ? process.argv[outIndex + 1] : 'docs/brand');
const RAW = path.resolve('.agent-local/output/readme');
const LIBRARY = path.resolve('.agent-local/tmp/readme-library');
const FONT_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com']);
const LOOKS = ['monochrome', 'spotify', 'apple-music', 'tidal', 'deezer', 'white'];
const SONG_SECONDS = 48;

const circles = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');
const ALBUMS = [
    {
        title: 'Night Drive',
        artist: 'Demo Avenue',
        cover: `<rect width="600" height="600" fill="#1b1040"/><circle cx="300" cy="270" r="170" fill="#ff5d73"/>
            ${circles(7, (i) => `<rect y="${270 + i * 26}" width="600" height="${4 + i * 3}" fill="#1b1040"/>`)}
            <path d="M0 460H600V600H0z" fill="#0d0722"/><path d="M285 460h30l130 140H155z" fill="#ffb199"/>`,
        songs: ['Neon', 'Harbor Lights', 'Last Train Home', 'Static', 'Open Windows', 'Afterglow', 'Slow Signal'],
    },
    {
        title: 'Tidelines',
        artist: 'Demo Coast',
        cover: `<rect width="600" height="600" fill="#f3e3c3"/>${circles(
            9,
            (i) =>
                `<path d="M0 ${190 + i * 48}q75-60 150 0t150 0t150 0t150 0V600H0z" fill="hsl(${190 + i * 4} 60% ${66 - i * 6}%)"/>`
        )}`,
        songs: ['Low Water', 'Salt'],
    },
    {
        title: 'Paper Moons',
        artist: 'Demo Quartet',
        cover: `<rect width="600" height="600" fill="#f2b632"/>${circles(
            9,
            (i) =>
                `<g transform="translate(${120 + (i % 3) * 180} ${120 + Math.floor(i / 3) * 180})"><circle r="70" fill="#1d2b4f"/><circle cx="${-60 + i * 15}" r="70" fill="#f2b632"/></g>`
        )}`,
        songs: ['First Quarter', 'Full'],
    },
    {
        title: 'Greenhouse',
        artist: 'Demo Garden',
        cover: `<rect width="600" height="600" fill="#0f3d2e"/>${circles(
            12,
            (i) =>
                `<ellipse cx="300" cy="170" rx="46" ry="150" fill="hsl(${100 + i * 6} 45% ${38 + (i % 3) * 12}%)" transform="rotate(${i * 30} 300 300)"/>`
        )}`,
        songs: ['Fern', 'Glass Roof'],
    },
    {
        title: 'Square One',
        artist: 'Demo Pixel',
        cover: `<rect width="600" height="600" fill="#ece9e2"/>${circles(
            8,
            (i) =>
                `<rect x="${40 + i * 33}" y="${40 + i * 33}" width="${520 - i * 66}" height="${520 - i * 66}" fill="${i % 2 ? '#ece9e2' : '#d6402b'}" transform="rotate(${i * 5} 300 300)"/>`
        )}`,
        songs: ['Grid', 'Corner'],
    },
    {
        title: 'Long Exposure',
        artist: 'Demo Observatory',
        cover: `<rect width="600" height="600" fill="#070b1f"/>${circles(
            16,
            (i) =>
                `<circle cx="420" cy="180" r="${30 + i * 32}" fill="none" stroke="hsl(${200 + i * 9} 80% 72%)" stroke-width="${2 + (i % 4) * 2}" stroke-dasharray="${90 + i * 40} ${50 + i * 13}"/>`
        )}`,
        songs: ['Polaris', 'Trails'],
    },
];

const LYRICS = [
    'Neon on the water',
    'Windows rolling down',
    'Every light is turning',
    'All across the town',
    'Keep the engine humming',
    'Let the evening stay',
    'We were always leaving',
    'Never far away',
    'Neon on the water',
    'Carry me to day',
];

/** ID3 tags inside a WAV file, so that the library shows real names, tempo, and key. */
function createTags(tags) {
    const frames = Object.entries(tags).map(([id, value]) => {
        const text = Buffer.from(`\0${value}`, 'latin1');
        const head = Buffer.alloc(10);
        head.write(id, 0);
        head.writeUInt32BE(text.length, 4);
        return Buffer.concat([head, text]);
    });
    const body = Buffer.concat(frames);
    const head = Buffer.from([
        0x49,
        0x44,
        0x33,
        3,
        0,
        0,
        ...[21, 14, 7, 0].map((shift) => (body.length >> shift) & 0x7f),
    ]);
    const tag = Buffer.concat([head, body, Buffer.alloc((head.length + body.length) % 2)]);
    const chunk = Buffer.alloc(8);
    chunk.write('id3 ', 0);
    chunk.writeUInt32LE(tag.length, 4);
    return Buffer.concat([chunk, tag]);
}

/** A song of kicks and chords that gets louder and quieter, so that its waveform has a shape. */
function createSong(bpm, tags) {
    const rate = 11025;
    const length = rate * SONG_SECONDS;
    const samples = Buffer.alloc(length * 2);
    for (let i = 0; i < length; i++) {
        const time = i / rate;
        const section = [0.35, 0.6, 0.95, 0.5, 1, 0.85, 0.4, 0.2][Math.floor((time / SONG_SECONDS) * 8)];
        const swell = 0.65 + 0.35 * Math.sin(time * 1.7) * Math.sin(time * 4.1);
        const chord = [220, 261.6, 329.6].reduce((sum, hertz) => sum + Math.sin(2 * Math.PI * hertz * time), 0) / 3;
        const kick = Math.sin(2 * Math.PI * 60 * time) * Math.exp(-(time % (60 / bpm)) * 14);
        samples.writeInt16LE(Math.round(section * swell * (0.35 * chord + 0.55 * kick) * 32000), i * 2);
    }
    const id3 = createTags(tags);
    const head = Buffer.alloc(44);
    head.write('RIFF', 0);
    head.writeUInt32LE(36 + samples.length + id3.length, 4);
    head.write('WAVEfmt ', 8);
    head.writeUInt32LE(16, 16);
    head.writeUInt16LE(1, 20);
    head.writeUInt16LE(1, 22);
    head.writeUInt32LE(rate, 24);
    head.writeUInt32LE(rate * 2, 28);
    head.writeUInt16LE(2, 32);
    head.writeUInt16LE(16, 34);
    head.write('data', 36);
    head.writeUInt32LE(samples.length, 40);
    return Buffer.concat([head, samples, id3]);
}

async function createLibrary(browser) {
    await fs.rm(LIBRARY, { recursive: true, force: true });
    const page = await browser.newPage({ viewport: { width: 600, height: 600 } });
    for (const { title, artist, cover, songs } of ALBUMS) {
        const folder = path.join(LIBRARY, title);
        await fs.mkdir(folder, { recursive: true });
        await page.setContent(
            `<body style="margin:0"><svg viewBox="0 0 600 600" width="600" height="600">${cover}</svg>`
        );
        await page.screenshot({ path: path.join(folder, 'cover.png') });
        for (const [index, song] of songs.entries()) {
            const bpm = 88 + ((index * 17) % 50);
            const tags = {
                TIT2: song,
                TPE1: artist,
                TALB: title,
                TRCK: index + 1,
                TYER: 2026,
                TBPM: bpm,
                TKEY: ['Am', 'C', 'Em', 'G', 'Dm', 'F', 'Bm'][index],
            };
            await fs.writeFile(path.join(folder, `0${index + 1} ${song}.wav`), createSong(bpm, tags));
        }
    }
    await page.close();
}

/** Serves the demo lyrics in the place of the lyrics service and blocks every other host. */
async function routeNetwork(page, origin) {
    const formatTime = (seconds) => `[00:${seconds.toFixed(2).padStart(5, '0')}]`;
    const song = {
        id: 1,
        name: 'Neon',
        trackName: 'Neon',
        artistName: 'Demo Avenue',
        albumName: 'Night Drive',
        duration: SONG_SECONDS,
        instrumental: false,
        plainLyrics: LYRICS.join('\n'),
        syncedLyrics: LYRICS.map((line, index) => `${formatTime(1 + index * 4.5)} ${line}`).join('\n'),
    };
    await page.route(
        (url) => /^https?:$/.test(url.protocol) && url.origin !== origin,
        (route) => {
            const url = new URL(route.request().url());
            if (FONT_HOSTS.has(url.hostname)) return route.continue();
            if (url.hostname !== 'lrclib.net') return route.abort();
            return route.fulfill({
                json: url.pathname.endsWith('/search') ? [song] : song,
                headers: { 'access-control-allow-origin': '*' },
            });
        }
    );
}

async function openPlayingAlbum(browser, origin, viewport) {
    const page = await browser.newPage({
        viewport,
        deviceScaleFactor: 2,
        colorScheme: 'dark',
        serviceWorkers: 'block',
    });
    page.setDefaultTimeout(20000);
    await routeNetwork(page, origin);
    // Without the folder picker the app falls back to a file input, which a script can fill
    await page.addInitScript(() => delete window.showDirectoryPicker);
    await page.goto(`${origin}/library`);
    await page.waitForFunction(() => document.documentElement.dataset.routeReady === 'true');
    await page.locator('#library-tab-local-trigger').click();
    const chooser = page.waitForEvent('filechooser');
    await page.locator('#add-local-folder-btn').click();
    await (await chooser).setFiles(LIBRARY);
    await page.waitForFunction(
        (count) => document.querySelectorAll('#local-files-content .card').length === count,
        ALBUMS.length
    );
    await page.evaluate(() => document.fonts.ready);
    return page;
}

async function playNeon(page) {
    await page.locator('#local-files-content').getByRole('link', { name: 'Night Drive' }).first().click();
    await page.locator('#album-detail-tracklist .track-play-btn').first().click();
    await page.waitForFunction(() => document.querySelector('#audio-player').currentTime > 0.3);
}

/** Moves the song to the given second, so that every capture shows the same progress. */
async function seek(page, seconds) {
    await page.evaluate((time) => {
        document.querySelector('#audio-player').currentTime = time;
    }, seconds);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(1200);
}

const setLook = (page, look) =>
    page.evaluate((name) => {
        const press = (selector) => document.querySelector(`#theme-picker .theme-option${selector}`).click();
        press('[data-theme="monochrome"][data-look]');
        press(`[data-theme="${name}"]`);
    }, look);

const shoot = (page, name) => page.screenshot({ path: path.join(RAW, `${name}.png`) });

async function captureDesktop(browser, origin) {
    const desktop = await openPlayingAlbum(browser, origin, { width: 1280, height: 800 });
    await playNeon(desktop);
    await desktop.waitForFunction(() => document.querySelector('#progress-bar').classList.contains('waveform-loaded'));
    await desktop.evaluate(() => history.back());
    await desktop.locator('#local-files-content .card').first().waitFor();
    for (const look of LOOKS) {
        await setLook(desktop, look);
        await seek(desktop, 17);
        await shoot(desktop, `look-${look}`);
    }
    await setLook(desktop, 'monochrome');
    await desktop.locator('#local-files-content').getByRole('link', { name: 'Night Drive' }).first().click();
    await desktop.locator('#album-detail-tracklist .track-item').first().waitFor();
    await seek(desktop, 17);
    await shoot(desktop, 'album');
    await desktop.locator('#studio-btn').click();
    await desktop.locator('[data-studio-preset]').nth(1).click();
    await seek(desktop, 17);
    await shoot(desktop, 'studio');
    await desktop.locator('[data-studio-preset]').first().click();
    await setLook(desktop, 'apple-music');
    await desktop.locator('#toggle-lyrics-btn').click();
    await desktop.waitForTimeout(3000);
    await seek(desktop, 18.5);
    await shoot(desktop, 'lyrics');
    await desktop.close();
}

async function capturePhone(browser, origin) {
    const phone = await openPlayingAlbum(browser, origin, { width: 390, height: 844 });
    await playNeon(phone);
    await phone.evaluate(() => scrollTo(0, 0));
    await seek(phone, 17);
    await shoot(phone, 'phone');
    await phone.close();
}

const STYLE = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&family=Inter:wght@400;600&display=block">
<style>
    * { box-sizing: border-box; margin: 0 }
    body { position: relative; overflow: hidden; background: #000; color: #fff; font-family: Inter, sans-serif }
    h1 { font: 800 104px/1 Archivo, sans-serif; font-stretch: 125%; letter-spacing: -0.035em }
    img { display: block }
    .shot { border: 1px solid #3a3a3a }
</style>`;

async function composeArt(browser) {
    const read = async (name) =>
        `data:image/png;base64,${(await fs.readFile(path.join(RAW, `${name}.png`))).toString('base64')}`;
    const logo = (await fs.readFile('public/images/monochrome_logo.svg', 'utf8')).replace('<svg', '<svg class="logo"');
    const compose = async (name, width, height, html) => {
        const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1.5 });
        await page.setContent(STYLE + html, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: path.join(OUT, `${name}.png`) });
        await page.close();
    };

    const hero = compose(
        'hero',
        1280,
        860,
        `<style>
            header { position: absolute; top: 72px; left: 72px; display: flex; gap: 34px; align-items: center }
            .logo { width: 104px; height: 104px }
            p { position: absolute; top: 208px; left: 72px; font-size: 30px; color: #b8b8b8 }
            .desktop { position: absolute; top: 300px; left: 72px; width: 1000px }
            .phone { position: absolute; top: 236px; right: 72px; width: 268px; outline: 10px solid #000 }
        </style>
        <header>${logo}<h1>Monochrome</h1></header>
        <p>Your music, in full quality. Free, with no ads.</p>
        <img class="desktop shot" src="${await read('album')}">
        <img class="phone shot" src="${await read('phone')}">`
    );

    const cells = await Promise.all(
        LOOKS.map(async (look) => `<img class="shot" src="${await read(`look-${look}`)}">`)
    );
    const looks = compose(
        'looks',
        1280,
        564,
        `<style>
            body { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; padding: 16px }
            img { width: 100% }
        </style>${cells.join('')}`
    );
    const features = [
        ['studio', 'studio'],
        ['lyrics', 'lyrics'],
        ['library', 'look-spotify'],
    ].map(async ([name, capture]) =>
        compose(name, 1280, 800, `<img src="${await read(capture)}" style="width:1280px">`)
    );
    await Promise.all([hero, looks, ...features]);
}

await fs.mkdir(OUT, { recursive: true });
await fs.mkdir(RAW, { recursive: true });
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
let exitCode = 0;
try {
    await createLibrary(browser);
    const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
    await Promise.all([captureDesktop(browser, origin), capturePhone(browser, origin)]);
    await composeArt(browser);
    console.log(`Saved the README pictures in ${path.relative('.', OUT)}.`);
} catch (error) {
    console.error(`README capture failed: ${error.message}`);
    exitCode = 1;
} finally {
    await browser.close();
    await server.close();
    await fs.rm(LIBRARY, { recursive: true, force: true });
}
process.exit(exitCode);
