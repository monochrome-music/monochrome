/**
 * Purpose: the one source of the security headers. Builds the content security policy from the finished pages, so that
 * inline scripts are allowed by hash and nothing else inline can run.
 * Outputs: dist/_headers for Cloudflare Pages, the nginx file named by NGINX_HEADERS_FILE, and headers in vite preview.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { loadEnv } from 'vite';
import { buildInjectionScript } from './vite-plugin-auth-gate.js';

const INLINE_SCRIPT = /<script(?![^>]*\s(?:src|type="application\/ld\+json"))[^>]*>([\s\S]*?)<\/script>/gi;
const BACKEND_VARIABLES = ['AUTH_URL', 'BETTER_AUTH_URL', 'POCKETBASE_URL', 'APPWRITE_ENDPOINT'];

export const STATIC_HEADERS = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'geolocation=(), microphone=(self), camera=()',
};

/** Rules that hold on every host, whatever else the site loads there. */
const FIXED_DIRECTIVES = ["object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"];

/**
 * @param {string[]} pages HTML of every page the server sends
 * @param {string[]} [backends] Configured account servers. Only these may use plain HTTP
 * @returns {string}
 */
export function buildContentSecurityPolicy(pages, backends = []) {
    const hashes = new Set();
    for (const html of pages) {
        for (const [, script] of html.matchAll(INLINE_SCRIPT)) {
            // Browsers hash the text after they normalise line endings
            const text = script.replace(/\r\n?/g, '\n');
            hashes.add(`'sha256-${createHash('sha256').update(text).digest('base64')}'`);
        }
    }
    const scriptSources = [
        "'self'",
        ...hashes,
        // The MilkDrop visualizer compiles its presets, and FFmpeg starts from a decompressed blob
        "'unsafe-eval'",
        'blob:',
        // Playback check, charts (Deezer only offers JSONP), Japanese lyrics, and visitor counts
        'https://challenges.cloudflare.com',
        'https://api.deezer.com',
        'https://cdn.jsdelivr.net/npm/',
        'https://plausible.canine.tools',
        'https://static.cloudflareinsights.com',
    ];
    const origins = new Set(backends.filter((url) => URL.canParse(url)).map((url) => new URL(url).origin));
    return [
        "default-src 'self'",
        `script-src ${scriptSources.join(' ')}`,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: blob: https:",
        "img-src 'self' data: blob: https:",
        "media-src 'self' data: blob: https:",
        `connect-src ${["'self'", 'data:', 'blob:', 'https:', 'wss:', ...origins].join(' ')}`,
        "worker-src 'self' blob:",
        'frame-src https://challenges.cloudflare.com https://www.youtube.com https://www.youtube-nocookie.com',
        ...FIXED_DIRECTIVES,
    ].join('; ');
}

/**
 * Cloudflare Pages limits a header line to 2,000 characters and serves the official site, whose script sources are set
 * in its dashboard. It therefore gets the fixed rules only. The desktop app frames /challenge, so that page may be framed.
 */
export function renderCloudflareHeaders() {
    const lines = Object.entries({ ...STATIC_HEADERS, 'Content-Security-Policy': FIXED_DIRECTIVES.join('; ') }).map(
        ([name, value]) => `  ${name}: ${value}`
    );
    return `/*\n${lines.join('\n')}\n\n/challenge*\n  ! X-Frame-Options\n  ! Content-Security-Policy\n`;
}

export function renderNginxHeaders(policy) {
    return Object.entries({ ...STATIC_HEADERS, 'Content-Security-Policy': policy })
        .map(([name, value]) => `add_header ${name} "${value}" always;\n`)
        .join('');
}

const readPages = (dir) =>
    readdirSync(dir)
        .filter((name) => name.endsWith('.html'))
        .map((name) => readFileSync(path.join(dir, name), 'utf8'));

export default function securityHeadersPlugin() {
    let config;
    let backends = [];
    let env = {};

    return {
        name: 'security-headers',
        config(_, { mode }) {
            env = loadEnv(mode, process.cwd(), '');
            backends = BACKEND_VARIABLES.map((name) => env[name]).filter(Boolean);
        },
        configResolved(resolved) {
            config = resolved;
        },
        closeBundle() {
            const outDir = path.resolve(config.root, config.build.outDir);
            if (config.command !== 'build' || !existsSync(outDir)) return;
            writeFileSync(path.join(outDir, '_headers'), renderCloudflareHeaders());
            const nginxFile = process.env.NGINX_HEADERS_FILE;
            if (nginxFile)
                writeFileSync(nginxFile, renderNginxHeaders(buildContentSecurityPolicy(readPages(outDir), backends)));
        },
        configurePreviewServer(server) {
            const outDir = path.resolve(config.root, config.build.outDir);
            // The auth gate adds its script when it serves the page, so it needs a hash too
            const pages = [...(existsSync(outDir) ? readPages(outDir) : []), buildInjectionScript(env) || ''];
            const headers = {
                ...STATIC_HEADERS,
                'Content-Security-Policy': buildContentSecurityPolicy(pages, backends),
            };
            server.middlewares.use((_req, res, next) => {
                for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
                next();
            });
        },
    };
}
