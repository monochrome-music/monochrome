/**
 * Purpose: Cross-platform single-command local launcher loading .env defaults and starting the Vite dev server cleanly.
 * Inputs: Environment variables HOST, PORT, and variables defined in .env.
 * Outputs: Live dev server bound to http://<HOST>:<PORT> with clean shutdown on SIGINT/SIGTERM.
 * Run: npm run dev
 */

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';

function loadDotEnv(filePath) {
    if (!fs.existsSync(filePath)) return;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
        }
        if (process.env[key] === undefined) {
            process.env[key] = val;
        }
    }
}

function isPortAvailable(host, port) {
    return new Promise((resolve) => {
        const server = net.createServer();
        server.once('error', () => resolve(false));
        server.once('listening', () => server.close(() => resolve(true)));
        server.listen(port, host);
    });
}

async function resolvePort(host, preferredPort) {
    for (let offset = 0; offset < 20; offset += 1) {
        const candidate = preferredPort + offset;
        if (await isPortAvailable(host, candidate)) {
            return candidate;
        }
    }
    throw new Error(`No available port found near ${preferredPort} on ${host}`);
}

async function main() {
    loadDotEnv(path.resolve('.env'));
    const host = process.env.HOST || '127.0.0.1';
    const requestedPort = Number.parseInt(process.env.PORT || '5173', 10);
    const basePort = Number.isFinite(requestedPort) && requestedPort > 0 ? requestedPort : 5173;
    const port = await resolvePort(host, basePort);

    if (port !== basePort) {
        console.log(`Port ${basePort} is busy, using port ${port} instead.`);
    }
    console.log(`Starting Monochrome dev server at http://${host}:${port}`);

    const viteBin = path.resolve('node_modules', 'vite', 'bin', 'vite.js');
    const child = spawn(process.execPath, [viteBin, '--host', host, '--port', String(port), ...process.argv.slice(2)], {
        stdio: 'inherit',
        env: process.env,
    });

    const stop = (signal) => {
        if (!child.killed) {
            child.kill(signal);
        }
    };

    process.on('SIGINT', () => stop('SIGINT'));
    process.on('SIGTERM', () => stop('SIGTERM'));

    child.on('exit', (code) => {
        process.exit(code ?? 0);
    });
}

main().catch((err) => {
    console.error(`Failed to start local dev server: ${err.message}`);
    process.exit(1);
});
