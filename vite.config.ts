import path from 'node:path';
import { constants, gzipSync } from 'node:zlib';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';

const commit = process.env.CF_PAGES_COMMIT_SHA;
if (commit) process.env.VITE_COMMIT_HASH ??= commit.slice(0, 7);

const API_PREFIX = '/__api';
const DAY = 24 * 60 * 60;

const MAX_ASSET_BYTES = 24 * 1024 * 1024;

const gzipOversizedWasm = (): Plugin => ({
    name: 'gzip-oversized-wasm',
    apply: 'build',
    generateBundle(_options, bundle) {
        for (const asset of Object.values(bundle)) {
            if (asset.type !== 'asset' || !asset.fileName.endsWith('.wasm')) continue;
            const source = typeof asset.source === 'string' ? Buffer.from(asset.source) : asset.source;
            if (source.byteLength <= MAX_ASSET_BYTES) continue;
            const from = path.basename(asset.fileName);
            const fileName = `${asset.fileName}.gz`;
            this.emitFile({
                type: 'asset',
                fileName,
                source: gzipSync(source, { level: constants.Z_BEST_COMPRESSION }),
            });
            delete bundle[asset.fileName];
            for (const chunk of Object.values(bundle)) {
                if (chunk.type === 'chunk') chunk.code = chunk.code.replaceAll(from, `${from}.gz`);
            }
        }
    },
});

// A missing file is answered with the home page. Failing instead keeps it out of every browser cache.
const savedAssets = (cacheName: string, maxEntries: number) => ({
    cacheName,
    expiration: { maxEntries, maxAgeSeconds: 60 * DAY },
    fetchOptions: { cache: 'no-cache' as const },
    plugins: [
        {
            fetchDidSucceed: async ({ response }: { response: Response }) => {
                if ((response.headers.get('content-type') ?? '').includes('text/html')) throw new Error('Missing file');
                return response;
            },
        },
    ],
});

const pwa = VitePWA({
    registerType: 'prompt',
    manifest: false,
    workbox: {
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['index.html', 'manifest.json'],
        navigateFallbackDenylist: [/^\/challenge(\.html)?$/, /^\/discord(\.html)?$/],
        importScripts: ['media-readahead.js', 'old-caches.js'],
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
            {
                urlPattern: ({ request }) =>
                    request.destination === 'script' ||
                    request.destination === 'worker' ||
                    request.destination === 'audioworklet',
                handler: 'CacheFirst',
                options: savedAssets('scripts-v2', 200),
            },
            {
                urlPattern: ({ url }) => /\/segue-[\w-]+\.wasm$/.test(url.pathname),
                handler: 'CacheFirst',
                options: { cacheName: 'segue', expiration: { maxEntries: 2, maxAgeSeconds: 60 * DAY } },
            },
            {
                urlPattern: ({ request }) => request.destination === 'style' || request.destination === 'font',
                handler: 'CacheFirst',
                options: savedAssets('styles-v2', 60),
            },
            {
                urlPattern: ({ request }) => request.destination === 'image',
                handler: 'StaleWhileRevalidate',
                options: { cacheName: 'images', expiration: { maxEntries: 500, maxAgeSeconds: 30 * DAY } },
            },
            {
                urlPattern: ({ request }) => request.destination === 'audio' || request.destination === 'video',
                handler: 'CacheFirst',
                options: {
                    cacheName: 'media',
                    expiration: { maxEntries: 50, maxAgeSeconds: 60 * DAY },
                    rangeRequests: true,
                },
            },
        ],
    },
});

export default defineConfig({
    plugins: [
        react(),
        pwa,
        gzipOversizedWasm(),
        {
            name: 'dev-api-origin',
            apply: 'serve',
            transformIndexHtml: () => [
                {
                    tag: 'script',
                    injectTo: 'head-prepend',
                    children: `window.__AUTH_URL__ = location.origin + '${API_PREFIX}';`,
                },
            ],
        },
    ],
    resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
    worker: { format: 'es' },
    server: {
        proxy: {
            [API_PREFIX]: {
                target: 'https://api.monochrome.st',
                changeOrigin: true,
                ws: true,
                secure: true,
                rewrite: (p) => p.slice(API_PREFIX.length),
                cookieDomainRewrite: '',
                headers: { origin: 'https://monochrome.st' },
            },
        },
    },
    build: {
        target: 'es2022',
        sourcemap: false,
        rolldownOptions: {
            output: {
                codeSplitting: {
                    groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }],
                },
            },
        },
    },
});
