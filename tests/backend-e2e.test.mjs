import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, test } from 'node:test';

import * as botMeta from '../functions/_shared/botMeta.js';
import { getTidalCoverUrl, isBlockedCopyright, TidalMetaAPI } from '../functions/_shared/tidalMetaApi.js';
import { getSheetId, normalizeArtistName, parseArtistsCSV, parseCSVRows } from '../functions/_shared/trackerCsv.js';
import { onRequest as onAbout } from '../functions/about/index.js';
import { onRequest as onAlbum } from '../functions/album/[id].js';
import { onRequest as onAlbumLegacy } from '../functions/album/t/[id].js';
import { onRequest as onArtist } from '../functions/artist/[id].js';
import { onRequest as onArtistLegacy } from '../functions/artist/t/[id].js';
import { onRequest as onDonate } from '../functions/donate/index.js';
import { onRequest as onLibrary } from '../functions/library/index.js';
import { onRequest as onParties } from '../functions/parties/index.js';
import { onRequest as onPlaylist } from '../functions/playlist/[id].js';
import { onRequest as onPlaylistLegacy } from '../functions/playlist/t/[id].js';
import { onRequest as onPodcast } from '../functions/podcasts/[id].js';
import { onRequest as onRecent } from '../functions/recent/index.js';
import { onRequest as onSettings } from '../functions/settings/index.js';
import { onRequest as onTrack } from '../functions/track/[id].js';
import { onRequest as onTrackLegacy } from '../functions/track/t/[id].js';
import { onRequest as onUnreleasedIndex } from '../functions/unreleased/index.js';
import { onRequest as onUnreleasedSheet } from '../functions/unreleased/[sheetId].js';
import { onRequest as onUnreleasedProject } from '../functions/unreleased/[sheetId]/[projectName].js';
import { onRequest as onUser } from '../functions/user/@[username].js';
import { onRequest as onUserPlaylist } from '../functions/userplaylist/[id].js';
import { createUploadMiddleware } from '../vite-plugin-upload.js';
import hotNewWorker from '../workers/hot-new-worker.js';

const BOT_UA = 'Discordbot/2.0 (+https://discordapp.com)';
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';

function createContext(url, { ua = BROWSER_UA, params = {}, env = {} } = {}) {
    let spaFallbackUrl = null;
    const assetsEnv = {
        ...env,
        ASSETS: {
            async fetch(req) {
                spaFallbackUrl = req.url;
                return new Response('<html><title>SPA</title></html>', {
                    status: 200,
                    headers: { 'Content-Type': 'text/html' },
                });
            },
        },
    };
    return {
        request: new Request(url, { headers: { 'User-Agent': ua } }),
        params,
        env: assetsEnv,
        getSpaFallbackUrl: () => spaFallbackUrl,
    };
}

let upstreamServer;
let upstreamUrl;

await describe('Backend E2E: Shared Utilities & CSV/Bot Helpers', async () => {
    await test('sanitizes HTML, validates HTTP(S) URLs, and builds safe bot meta responses', () => {
        assert.equal(botMeta.escapeHtml(`<script>"'&`), '&lt;script&gt;&quot;&#39;&amp;');
        assert.equal(botMeta.sanitizeHttpUrl('https://monochrome.tf/cover.jpg'), 'https://monochrome.tf/cover.jpg');
        assert.equal(botMeta.sanitizeHttpUrl('javascript:alert(1)'), '');
        assert.equal(botMeta.sanitizeHttpUrl('data:text/html,xss'), '');

        const res = botMeta.renderBotMetaResponse({
            title: 'Test <Title>',
            description: 'Safe & Sound',
            pageUrl: 'https://monochrome.tf/album/1',
            imageUrl: 'javascript:evil()',
        });
        assert.equal(res.status, 200);
    });

    await test('parses RFC 4180 tracker CSV, extracts sheet IDs, and filters blocked copyrights', () => {
        const csv = 'name,url\n"Artist, One","https://docs.google.com/spreadsheets/d/sheet_123/edit"\n';
        const rows = parseCSVRows(csv);
        assert.equal(rows.length, 2);
        const parsed = parseArtistsCSV(csv);
        assert.equal(parsed[0].name, 'Artist, One');
        assert.equal(getSheetId(parsed[0].url), 'sheet_123');
        assert.equal(normalizeArtistName('Daft Punk!'), 'daftpunk');
        assert.equal(getTidalCoverUrl('a-b-c', '640'), 'https://resources.tidal.com/images/a/b/c/640x640.jpg');
        assert.equal(isBlockedCopyright('Sony / Generic'), false);
        assert.equal(isBlockedCopyright({ text: 'Licensed via Zee Music Company' }), true);
    });
});

await describe('Backend E2E: All Cloudflare Pages Edge Handlers', async () => {
    before(async () => {
        upstreamServer = http.createServer((req, res) => {
            const u = new URL(req.url, 'http://127.0.0.1');
            res.setHeader('Content-Type', 'application/json');

            if (u.pathname === '/api/users/alice') {
                res.end(
                    JSON.stringify({
                        username: 'alice',
                        display_name: 'Alice <Script>',
                        about: 'Hi "Monochrome" & Friends',
                        status: JSON.stringify({ text: 'Midnight City' }),
                        avatar_url: 'javascript:alert(1)',
                        banner_url: 'https://cdn.example.com/banner.jpg',
                    })
                );
                return;
            }
            if (u.pathname === '/api/public/playlists/pl-1') {
                res.end(
                    JSON.stringify({
                        name: 'Roadtrip <Mix>',
                        cover_url: 'data:text/html,<script>',
                        tracks: JSON.stringify([
                            {
                                item_id: '10',
                                item_type: 'track',
                                duration: '3:30',
                                metadata: { album: { cover: 'abc-def' } },
                            },
                            { item_id: '11', item_type: 'track', duration: 90, metadata: {} },
                        ]),
                    })
                );
                return;
            }
            res.statusCode = 404;
            res.end(JSON.stringify({ error: 'not found' }));
        });
        await new Promise((resolve) => upstreamServer.listen(0, '127.0.0.1', resolve));
        const addr = upstreamServer.address();
        upstreamUrl = `http://127.0.0.1:${addr.port}`;
    });

    after(async () => {
        await new Promise((resolve) => upstreamServer.close(resolve));
    });

    const staticRoutes = [
        { name: 'about', handler: onAbout, expectedTitle: 'About, Features, and FAQ | Monochrome' },
        { name: 'donate', handler: onDonate, expectedTitle: 'Donate | Monochrome' },
        { name: 'library', handler: onLibrary, expectedTitle: 'Library | Monochrome' },
        { name: 'parties', handler: onParties, expectedTitle: 'Listening Parties | Monochrome' },
        { name: 'recent', handler: onRecent, expectedTitle: 'Recently Played | Monochrome' },
        { name: 'settings', handler: onSettings, expectedTitle: 'Settings | Monochrome' },
        { name: 'unreleased', handler: onUnreleasedIndex, expectedTitle: 'Unreleased Music | Monochrome' },
    ];

    for (const { name, handler, expectedTitle } of staticRoutes) {
        await test(`static handler /${name} serves bot meta for crawlers and SPA fallback for browsers`, async () => {
            const botCtx = createContext(`https://monochrome.tf/${name}`, { ua: BOT_UA });
            const botRes = await handler(botCtx);
            const botHtml = await botRes.text();
            assert.match(botHtml, new RegExp(expectedTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));

            const userCtx = createContext(`https://monochrome.tf/${name}`, { ua: BROWSER_UA });
            const userRes = await handler(userCtx);
            assert.equal(await userRes.text(), '<html><title>SPA</title></html>');
            assert.equal(userCtx.getSpaFallbackUrl(), 'https://monochrome.tf/');
        });
    }

    await test('user/@[username] sanitizes XSS payloads and blocks non-HTTP avatar/banner URLs', async () => {
        const ctx = createContext('https://monochrome.tf/user/@alice', {
            ua: BOT_UA,
            params: { username: 'alice' },
            env: { AUTH_SERVER_URL: upstreamUrl },
        });
        const res = await onUser(ctx);
        const html = await res.text();
        assert.match(html, /Alice &lt;Script&gt; \(@alice\)/);
        assert.doesNotMatch(html, /javascript:alert/);
        assert.match(html, /https:\/\/cdn\.example\.com\/banner\.jpg/);
    });

    await test('userplaylist/[id] calculates duration safely and strips unsafe cover_url', async () => {
        const ctx = createContext('https://monochrome.tf/userplaylist/pl-1', {
            ua: BOT_UA,
            params: { id: 'pl-1' },
            env: { AUTH_SERVER_URL: upstreamUrl },
        });
        const res = await onUserPlaylist(ctx);
        const html = await res.text();
        assert.match(html, /Roadtrip &lt;Mix&gt;/);
        assert.match(html, /2 Tracks • 5 min/);
        assert.doesNotMatch(html, /data:text\/html/);
        assert.match(html, /resources\.tidal\.com\/images\/abc\/def\/1080x1080\.jpg/);
    });

    await test('dynamic Tidal, Podcast, and Unreleased handlers handle mocks cleanly and guard invalid params', async () => {
        const origFetch = globalThis.fetch;
        globalThis.fetch = async (input) => {
            const url = typeof input === 'string' ? input : input.url;
            if (url.includes('auth.tidal.com/v1/oauth2/token')) {
                return new Response(JSON.stringify({ access_token: 'tok-1' }), { status: 200 });
            }
            if (url.includes('/v1/albums/album-nan')) {
                return new Response(
                    JSON.stringify({
                        title: 'Bad Date Album',
                        artist: { name: 'Tester' },
                        releaseDate: 'not-a-date',
                        numberOfTracks: 8,
                        cover: '11-22-33',
                    }),
                    { status: 200 }
                );
            }
            if (url.includes('/v1/albums/album-dmca')) {
                return new Response(JSON.stringify({ title: 'Blocked', copyright: 'Zee Music Co' }), { status: 200 });
            }
            if (url.includes('/v1/artists/202')) {
                return new Response(JSON.stringify({ name: 'Daft Punk', picture: 'art-1' }), { status: 200 });
            }
            if (url.includes('/v1/playlists/pl-2')) {
                return new Response(JSON.stringify({ title: 'Night Mix', numberOfTracks: 12, image: 'p-1' }), {
                    status: 200,
                });
            }
            if (url.includes('/v1/tracks/404')) {
                return new Response(
                    JSON.stringify({
                        title: 'Get Lucky',
                        version: 'Radio Edit',
                        artists: [{ name: 'Daft Punk' }],
                        album: { title: 'RAM', cover: 'tr-1' },
                        duration: 248,
                        previewUrl: 'javascript:evil()',
                    }),
                    { status: 200 }
                );
            }
            if (url.includes('podcastindex.org')) {
                return new Response(
                    JSON.stringify({
                        status: 'true',
                        feed: { title: 'Audio Show', author: 'Host', episodeCount: 15, image: 'javascript:bad' },
                    }),
                    { status: 200 }
                );
            }
            if (url.includes('artists.csv')) {
                return new Response('name,url\n"ArtistX","https://docs.google.com/spreadsheets/d/s1/edit"\n', {
                    status: 200,
                });
            }
            if (url.includes('trackerapi.artistgrid.cx/sh/s1/')) {
                return new Response(
                    JSON.stringify({ eras: [{ name: 'Era One', cover_art: 'https://img.example.com/era.png' }] }),
                    { status: 200 }
                );
            }
            return new Response('{}', { status: 404 });
        };

        try {
            const tidalEnv = { TIDAL_CLIENT_ID: 'cid', TIDAL_CLIENT_SECRET: 'csec' };

            // Album without valid releaseDate must not emit NaN
            const albumRes = await onAlbum(
                createContext('https://monochrome.tf/album/album-nan', {
                    ua: BOT_UA,
                    params: { id: 'album-nan' },
                    env: tidalEnv,
                })
            );
            const albumHtml = await albumRes.text();
            assert.match(albumHtml, /Bad Date Album/);
            assert.doesNotMatch(albumHtml, /\bNaN\b/);

            // Blocked copyright album returns DMCA notice
            const dmcaRes = await onAlbumLegacy(
                createContext('https://monochrome.tf/album/t/album-dmca', {
                    ua: BOT_UA,
                    params: { id: 'album-dmca' },
                    env: tidalEnv,
                })
            );
            assert.match(await dmcaRes.text(), /DMCA notice/);

            // Artist + legacy alias
            const artistRes = await onArtist(
                createContext('https://monochrome.tf/artist/202', {
                    ua: BOT_UA,
                    params: { id: '202' },
                    env: tidalEnv,
                })
            );
            assert.match(await artistRes.text(), /Daft Punk/);
            const artistLegacyRes = await onArtistLegacy(
                createContext('https://monochrome.tf/artist/t/202', { ua: BROWSER_UA, params: { id: '202' } })
            );
            assert.equal(await artistLegacyRes.text(), '<html><title>SPA</title></html>');

            // Playlist + legacy alias
            const playlistRes = await onPlaylist(
                createContext('https://monochrome.tf/playlist/pl-2', {
                    ua: BOT_UA,
                    params: { id: 'pl-2' },
                    env: tidalEnv,
                })
            );
            assert.match(await playlistRes.text(), /Night Mix/);
            const playlistLegacyRes = await onPlaylistLegacy(
                createContext('https://monochrome.tf/playlist/t/pl-2', { ua: BROWSER_UA, params: { id: 'pl-2' } })
            );
            assert.equal(await playlistLegacyRes.text(), '<html><title>SPA</title></html>');

            // Track strips unsafe previewUrl
            const trackRes = await onTrack(
                createContext('https://monochrome.tf/track/404', {
                    ua: BOT_UA,
                    params: { id: '404' },
                    env: tidalEnv,
                })
            );
            const trackHtml = await trackRes.text();
            assert.match(trackHtml, /Get Lucky \(Radio Edit\)/);
            assert.doesNotMatch(trackHtml, /javascript:evil/);
            const trackLegacyRes = await onTrackLegacy(
                createContext('https://monochrome.tf/track/t/404', { ua: BROWSER_UA, params: { id: '404' } })
            );
            assert.equal(await trackLegacyRes.text(), '<html><title>SPA</title></html>');

            // Podcast validates image
            const podRes = await onPodcast(
                createContext('https://monochrome.tf/podcasts/99', {
                    ua: BOT_UA,
                    params: { id: '99' },
                    env: { PODCASTINDEX_API_KEY: 'k', PODCASTINDEX_API_SECRET: 's' },
                })
            );
            const podHtml = await podRes.text();
            assert.match(podHtml, /Audio Show/);
            assert.doesNotMatch(podHtml, /javascript:bad/);

            // Unreleased sheet + project (plus malformed %ZZ guard)
            const sheetRes = await onUnreleasedSheet(
                createContext('https://monochrome.tf/unreleased/s1', { ua: BOT_UA, params: { sheetId: 's1' } })
            );
            assert.match(await sheetRes.text(), /ArtistX \| Unreleased/);

            const projRes = await onUnreleasedProject(
                createContext('https://monochrome.tf/unreleased/s1/Era%20One', {
                    ua: BOT_UA,
                    params: { sheetId: 's1', projectName: 'Era%20One' },
                })
            );
            assert.match(await projRes.text(), /Era One - ArtistX/);

            const badParamRes = await onUnreleasedProject(
                createContext('https://monochrome.tf/unreleased/s1/%ZZ', {
                    ua: BOT_UA,
                    params: { sheetId: 's1', projectName: '%ZZ' },
                })
            );
            assert.equal(await badParamRes.text(), '<html><title>SPA</title></html>');
        } finally {
            globalThis.fetch = origFetch;
        }
    });
});

await describe('Backend E2E: Worker & Upload Middleware', async () => {
    await test('the Tidal token goes to Tidal unless the deployment names its own proxy', async (t) => {
        const hosts = [];
        t.mock.method(globalThis, 'fetch', async (url, init) => {
            if (init.headers.Authorization === 'Bearer tok') hosts.push(new URL(url).host);
            return Response.json({ access_token: 'tok' });
        });
        await new TidalMetaAPI('id', 'secret').getTrackMetadata('1');
        await new TidalMetaAPI('id', 'secret', 'https://proxy.example/api/').getTrackMetadata('1');
        assert.deepEqual(hosts, ['api.tidal.com', 'proxy.example']);
    });

    await test('hot-new-worker handles CORS, invalid routes/genres, missing KV, and cached payload', async () => {
        const opt = await hotNewWorker.fetch(new Request('https://worker.example/explore', { method: 'OPTIONS' }), {});
        assert.equal(opt.headers.get('Access-Control-Allow-Origin'), '*');

        const notFound = await hotNewWorker.fetch(new Request('https://worker.example/other'), {});
        assert.equal(notFound.status, 404);

        const missingKv = await hotNewWorker.fetch(new Request('https://worker.example/explore'), {});
        assert.equal(missingKv.status, 500);

        const kvStore = new Map([
            [
                'g:0',
                {
                    ranAt: Date.now(),
                    srcAt: Date.now(),
                    out: { complete: true, newAlbums: [{ id: 1 }], albums: [], tracks: [] },
                },
            ],
        ]);
        const env = { EXPLORE: { get: async (k) => kvStore.get(k) || null, put: async () => {} } };
        for (const genre of ['-1', '132x', '999999']) {
            const res = await hotNewWorker.fetch(new Request(`https://worker.example/explore?genre=${genre}`), env);
            assert.equal(res.status, 400, `genre ${genre}`);
        }

        const ok = await hotNewWorker.fetch(new Request('https://worker.example/explore?genre=0'), env);
        assert.equal(ok.status, 200);
        const json = await ok.json();
        assert.equal(json.complete, true);
        assert.equal(json.newAlbums.length, 1);
    });

    await test('upload middleware enforces origin, auth, MIME, and relays valid uploads', async () => {
        const mw = createUploadMiddleware(
            () => ({ AUTH_ENABLED: 'true', MEDIA_UPLOAD_API_KEY: 'secret-key' }),
            async () => new Response('https://files.catbox.moe/demo.png', { status: 200 })
        );

        let result;
        const makeRes = () => ({
            statusCode: 200,
            headers: {},
            setHeader(k, v) {
                this.headers[k] = v;
            },
            end(body) {
                result = { status: this.statusCode, body: JSON.parse(body) };
            },
        });

        await mw(
            { url: '/upload', method: 'POST', headers: { host: 'localhost:5173', origin: 'https://evil.com' } },
            makeRes(),
            () => {}
        );
        assert.equal(result.status, 403);

        await mw(
            { url: '/upload', method: 'POST', headers: { host: 'localhost:5173', origin: 'http://localhost:5173' } },
            makeRes(),
            () => {}
        );
        assert.equal(result.status, 401);

        let passedNext = false;
        await mw({ url: '/other', method: 'GET' }, makeRes(), () => {
            passedNext = true;
        });
        assert.equal(passedNext, true);
    });
});
