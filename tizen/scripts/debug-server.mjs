#!/usr/bin/env node
// Host side of the Tizen debug bridge. The injected client (build:tizen --debug)
// posts console/network/performance data here and polls for evaluation commands.
// Nothing in this file is part of the packaged application.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { distDir } from './tizen-env.mjs';

const port = Number(process.env.TIZEN_DEBUG_PORT || 8787);
const logFile = path.join(distDir, 'tizen-debug.log');
fs.mkdirSync(distDir, { recursive: true });
fs.writeFileSync(logFile, '');

const queue = [];

function readBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        req.on('error', reject);
    });
}

function short(value, max = 400) {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    return text.length > max ? `${text.slice(0, max)}...` : text;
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

const server = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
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
    if (url.pathname === '/queue') {
        // POST for large expressions (GET URLs hit the header-size limit).
        const js = req.method === 'POST' ? await readBody(req) : url.searchParams.get('js');
        if (js) queue.push(js);
        res.end(String(queue.length));
        return;
    }
    if (url.pathname === '/cmd') {
        res.setHeader('Cache-Control', 'no-store');
        res.end(queue.shift() || '');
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
        fs.appendFileSync(logFile, `${JSON.stringify({ at: new Date().toISOString(), kind, data })}\n`);
        printEntry(kind, data);
        res.end('ok');
        return;
    }
    res.writeHead(404);
    res.end('not found');
});

server.listen(port, '0.0.0.0', () => {
    console.log(`Tizen debug bridge listening on http://0.0.0.0:${port}`);
    console.log(`Log file: ${logFile}`);
    console.log('Queue JS with: GET /queue?js=<url-encoded expression>');
});
