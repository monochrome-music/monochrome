#!/usr/bin/env node
// Queues a JavaScript expression for the Tizen debug bridge and waits for its
// result. Requires the debug server (debug:serve) and a WGT built with --debug.
// Usage: node tizen/scripts/debug-cmd.mjs "document.title"
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { distDir, debugTokenFile, readDebugToken } from './tizen-env.mjs';

const argv = process.argv.slice(2);
const fileIndex = argv.indexOf('--file');
let expression;
if (fileIndex >= 0) {
    const file = argv[fileIndex + 1];
    if (!file) {
        console.error('Usage: node tizen/scripts/debug-cmd.mjs --file <script.js>');
        process.exit(2);
    }
    expression = fs.readFileSync(file, 'utf8').trim();
} else {
    expression = argv.join(' ');
}
if (!expression) {
    console.error('Usage: node tizen/scripts/debug-cmd.mjs "<javascript expression>" | --file <script.js>');
    process.exit(2);
}

const port = Number(process.env.TIZEN_DEBUG_PORT || 8787);
const logFile = path.join(distDir, 'tizen-debug.log');
const waitMs = Number(process.env.TIZEN_DEBUG_WAIT || 15000);

const token = readDebugToken();
if (!token) {
    console.error(
        `No debug token found. Start "bun run debug:serve" first (token file: ${debugTokenFile}) or set TIZEN_DEBUG_TOKEN.`
    );
    process.exit(1);
}

const readLines = () => {
    try {
        return fs
            .readFileSync(logFile, 'utf8')
            .split(/\r?\n/)
            .filter(Boolean)
            .map((line) => {
                try {
                    return JSON.parse(line);
                } catch {
                    return null;
                }
            })
            .filter(Boolean);
    } catch {
        return [];
    }
};

// Baseline before submitting: records from earlier invocations must never
// satisfy this one, while the submitted command's result is included even if
// it completes immediately.
const startIndex = readLines().length;
const id = randomUUID();

const response = await fetch(`http://127.0.0.1:${port}/queue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ id, js: expression }),
});
if (!response.ok) {
    console.error(`Debug server answered ${response.status}. Is "bun run debug:serve" running?`);
    process.exit(1);
}

const deadline = Date.now() + waitMs;
while (Date.now() < deadline) {
    const lines = readLines();
    for (let i = lines.length - 1; i >= startIndex; i--) {
        const entry = lines[i];
        if (entry.kind === 'result' && entry.data?.id === id) {
            console.log(entry.data.value);
            process.exit(0);
        }
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
}

console.error(`No result within ${waitMs} ms. Is the app running and the bridge connected?`);
process.exit(1);
