#!/usr/bin/env node
// Host side of the Tizen debug bridge. The injected client (build:tizen --debug)
// posts console/network/performance data here and polls for evaluation commands.
// Nothing in this file is part of the packaged application.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { distDir, debugTokenFile, resolveDebugToken } from './tizen-env.mjs';

const port = Number(process.env.TIZEN_DEBUG_PORT || 8787);
const logFile = path.join(distDir, 'tizen-debug.log');
fs.mkdirSync(distDir, { recursive: true });
fs.writeFileSync(logFile, '');

// Every bridge request must carry this shared token. It is persisted so the
// CLI (debug-cmd) and the injected client (build-tizen) resolve the same value.
const token = resolveDebugToken({ create: true });

// Browser origins allowed to talk to the bridge. The packaged Tizen app runs
// from file:// and therefore sends "null" (or no Origin header at all).
// CORS only tells the browser what to expose; the token is the access control.
const allowedOrigins = new Set(
    (process.env.TIZEN_DEBUG_ORIGINS || 'null')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean)
);

const queue = [];

function bearerToken(req) {
    const match = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
    return match ? match[1].trim() : '';
}

function authorized(req) {
    const provided = Buffer.from(bearerToken(req));
    const expected = Buffer.from(token);
    return provided.length > 0 && provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        req.on('error', reject);
    });
}

function short(value, max = 400) {
    let text;
    if (typeof value === 'string') {
        text = value;
    } else {
        try {
            text = JSON.stringify(value);
        } catch {
            text = String(value);
        }
        // JSON.stringify returns undefined for undefined/functions/symbols.
        if (text === undefined) text = String(value);
    }
    return text.length > max ? `${text.slice(0, max)}...` : text;
}

function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validResult(data) {
    return (
        isObject(data) &&
        typeof data.id === 'string' &&
        data.id.length > 0 &&
        'value' in data &&
        (data.cmd === undefined || typeof data.cmd === 'string')
    );
}

function validLog(data) {
    if (Array.isArray(data)) return data.every((item) => isObject(item) && typeof item.type === 'string');
    return isObject(data) && typeof data.type === 'string';
}

function printEntry(kind, entry) {
    if (kind === 'log' && Array.isArray(entry)) {
        for (const item of entry) {
            console.log(`[${item.type}] ${short(item.data)}`);
        }
        return;
    }
    if (kind === 'result') {
        console.log(`[RESULT] ${short(entry.cmd, 160)} => ${short(entry.value, 1200)}`);
        return;
    }
    console.log(`[${kind}] ${short(entry, 1200)}`);
}

async function handleRequest(req, res) {
    const origin = req.headers.origin;
    if (origin && !allowedOrigins.has(origin)) {
        res.writeHead(403);
        res.end('origin not allowed');
        return;
    }
    if (origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    const url = new URL(req.url, `http://127.0.0.1:${port}`);

    if (url.pathname === '/ping') {
        res.end('pong');
        return;
    }
    if (!authorized(req)) {
        res.writeHead(401, { 'WWW-Authenticate': 'Bearer' });
        res.end('unauthorized');
        return;
    }

    if (url.pathname === '/queue') {
        // POST for large expressions (GET URLs hit the header-size limit).
        let job;
        if (req.method === 'POST') {
            const body = await readBody(req);
            try {
                job = JSON.parse(body);
            } catch {
                job = null;
            }
        } else {
            job = { id: url.searchParams.get('id'), js: url.searchParams.get('js') };
        }
        if (!isObject(job) || typeof job.id !== 'string' || !job.id || typeof job.js !== 'string' || !job.js) {
            res.writeHead(400);
            res.end('invalid command: expected { "id": "...", "js": "..." }');
            return;
        }
        queue.push({ id: job.id, js: job.js });
        res.end(String(queue.length));
        return;
    }
    if (url.pathname === '/cmd') {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(queue.shift() || null));
        return;
    }
    if (url.pathname === '/log' || url.pathname === '/result') {
        const body = await readBody(req);
        let data;
        try {
            data = JSON.parse(body);
        } catch {
            data = body;
        }
        const kind = url.pathname.slice(1);
        const valid = kind === 'result' ? validResult(data) : validLog(data);
        if (!valid) {
            res.writeHead(400);
            res.end(`invalid ${kind} payload`);
            return;
        }
        fs.appendFileSync(logFile, `${JSON.stringify({ at: new Date().toISOString(), kind, data })}\n`);
        printEntry(kind, data);
        res.end('ok');
        return;
    }
    res.writeHead(404);
    res.end('not found');
}

// The async handler can reject (socket errors, malformed bodies, ...). Keep the
// bridge alive instead of letting an unhandled rejection terminate the process.
const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((error) => {
        console.error('[debug-server] request failed:', error);
        try {
            if (!res.headersSent) res.writeHead(500);
            res.end('internal error');
        } catch {
            /* connection already gone */
        }
    });
});

server.listen(port, '0.0.0.0', () => {
    console.log(`Tizen debug bridge listening on http://0.0.0.0:${port}`);
    console.log(`Log file: ${logFile}`);
    console.log(`Token file: ${debugTokenFile}`);
    console.log(`Allowed browser origins: ${[...allowedOrigins].join(', ') || '(none)'}`);
});
