import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import authGatePlugin from './vite-plugin-auth-gate.js';
import blobAssetPlugin from './vite-plugin-blob.js';
import securityHeadersPlugin from './vite-plugin-security-headers.js';
import siteMetaPlugin from './vite-plugin-site-meta.js';
import svgUse from './vite-plugin-svg-use.js';
import uploadPlugin from './vite-plugin-upload.js';
import { playwright } from '@vitest/browser-playwright';
import { execSync } from 'child_process';
import { readFileSync } from 'fs';

const DEV_API_PREFIX = '/__api';
const DEV_API_TARGET = 'https://api.monochrome.st';

function devCorsProxyPlugin() {
    return {
        name: 'dev-cors-proxy',
        apply: 'serve' as const,
        transformIndexHtml() {
            return [
                {
                    tag: 'script',
                    injectTo: 'head-prepend' as const,
                    children: `window.__AUTH_URL__ = window.__POCKETBASE_URL__ = location.origin + '${DEV_API_PREFIX}';`,
                },
            ];
        },
    };
}

function getGitCommitHash() {
    try {
        return execSync('git rev-parse --short HEAD').toString().trim();
    } catch {
        return 'unknown';
    }
}

export default defineConfig(({ mode }) => {
    const commitHash = getGitCommitHash();
    const { version } = JSON.parse(readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as {
        version: string;
    };
    const isDev = mode === 'development';

    return {
        root: path.resolve(__dirname),
        test: {
            // https://vitest.dev/guide/browser/
            include: ['js/**/*.test.{js,ts}'],
            browser: {
                enabled: true,
                provider: playwright({
                    launchOptions: {
                        args: ['--disable-web-security'],
                    },
                }),
                headless: !!process.env.HEADLESS,
                instances: [{ browser: 'chromium' }],
            },
        },
        base: './',
        define: {
            __COMMIT_HASH__: JSON.stringify(commitHash),
            __APP_VERSION__: JSON.stringify(version),
            __VITEST__: !!process.env.VITEST,
            'process.env.CI': JSON.stringify(process.env.CI ?? ''),
        },
        worker: {
            format: 'es',
        },
        resolve: {
            alias: {
                '!lucide': '/node_modules/lucide-static/icons',
                '!simpleicons': '/node_modules/simple-icons/icons',
                '!': '/node_modules',

                pocketbase: '/node_modules/pocketbase/dist/pocketbase.es.js',
            },
        },
        optimizeDeps: {
            // Scanning every test file can outlast the browser connection timeout, and the list below is complete.
            noDiscovery: !!process.env.VITEST,
            exclude: ['pocketbase', '@ffmpeg/ffmpeg', '@ffmpeg/util'],
            include: [
                'workbox-window',
                'signalsmith-stretch',
                '@sentry/browser',
                '@capacitor/haptics',
                'fuse.js',
                // Pre-bundle everything tests pull in, so vitest doesn't reload mid-run on a cold cache.
                '@capacitor/core',
                '@capacitor/app',
                '@capacitor/browser',
                '@capgo/capacitor-media-session',
                'hls.js',
                'better-auth/client',
                'client-zip',
            ],
        },
        server: {
            proxy: {
                [DEV_API_PREFIX]: {
                    target: DEV_API_TARGET,
                    changeOrigin: true,
                    secure: true,
                    rewrite: (p) => p.slice(DEV_API_PREFIX.length),
                    cookieDomainRewrite: '',
                    headers: { origin: 'https://monochrome.st' },
                },
            },
            fs: {
                allow: ['.', 'node_modules'],
                // host: true,
                // allowedHosts: ['<your_tailscale_hostname>'], // e.g. pi5.tailf5f622.ts.net
            },
        },
        // preview: {
        //     host: true,
        //     allowedHosts: ['<your_tailscale_hostname>'], // e.g. pi5.tailf5f622.ts.net
        // },
        build: {
            outDir: 'dist',
            emptyOutDir: true,
            sourcemap: false,
            minify: 'esbuild',
            reportCompressedSize: false,
            rollupOptions: {
                treeshake: true,
            },
        },
        plugins: [
            siteMetaPlugin(),
            devCorsProxyPlugin(),
            // Before the gate, which answers requests itself
            securityHeadersPlugin(),
            authGatePlugin(),
            uploadPlugin(),
            blobAssetPlugin(),
            svgUse(),
            !process.env.VITEST &&
                VitePWA({
                    registerType: 'prompt',
                    devOptions: {
                        enabled: true,
                        type: 'classic',
                        disableRuntimeConfig: true,
                        suppressWarnings: true,
                    },
                    workbox: {
                        skipWaiting: true,
                        clientsClaim: true,
                        globPatterns: ['index.html', 'manifest.json'],
                        importScripts: ['media-readahead.js'],
                        cleanupOutdatedCaches: true,
                        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024, // 3 MiB limit
                        // Define runtime caching strategies
                        runtimeCaching: [
                            {
                                urlPattern: ({ request }) =>
                                    request.destination === 'script' || request.destination === 'worker',
                                handler: isDev ? 'NetworkFirst' : 'CacheFirst',
                                options: {
                                    cacheName: 'scripts',
                                    expiration: {
                                        maxEntries: 200,
                                        maxAgeSeconds: 60 * 24 * 60 * 60,
                                    },
                                },
                            },
                            {
                                urlPattern: ({ request }) =>
                                    request.destination === 'style' || request.destination === 'font',
                                handler: 'CacheFirst',
                                options: {
                                    cacheName: 'static-resources',
                                    expiration: {
                                        maxEntries: 60,
                                        maxAgeSeconds: 60 * 24 * 60 * 60,
                                    },
                                },
                            },
                            {
                                urlPattern: ({ request }) => request.destination === 'image',
                                handler: 'StaleWhileRevalidate',
                                options: {
                                    cacheName: 'images',
                                    expiration: {
                                        maxEntries: 500,
                                        maxAgeSeconds: 30 * 24 * 60 * 60, // 30 Days
                                    },
                                },
                            },
                            {
                                urlPattern: ({ request }) =>
                                    request.destination === 'audio' || request.destination === 'video',
                                handler: 'CacheFirst',
                                options: {
                                    cacheName: 'media',
                                    expiration: {
                                        maxEntries: 50,
                                        maxAgeSeconds: 60 * 24 * 60 * 60, // 60 Days
                                    },
                                    rangeRequests: true, // Support scrubbing
                                },
                            },
                        ],
                    },
                    includeAssets: ['discord.html'],
                    manifest: false, // Use existing public/manifest.json
                }),
        ],
    };
});
