/**
 * Purpose: Cross-platform single-command local launcher. Installs dependencies when they are missing or changed, loads
 * .env, and starts the Vite dev server.
 * Inputs: Environment variables HOST, PORT, and variables defined in .env.
 * Outputs: Live dev server bound to http://<HOST>:<PORT> with clean shutdown on Ctrl+C, and .cache/dev-setup.json, the
 * hash of the last installed dependency list.
 * Run: npm run dev
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';

const SETUP_STAMP = path.resolve('.cache', 'dev-setup.json');
const VITE_BIN = path.resolve('node_modules', 'vite', 'bin', 'vite.js');

/** Changes whenever the dependencies, or the versions they are locked to, change. */
function getDependencyHash() {
    const { dependencies, devDependencies, overrides } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    return crypto
        .createHash('sha256')
        .update(JSON.stringify({ dependencies, devDependencies, overrides }))
        .update(fs.readFileSync('bun.lock'))
        .digest('hex');
}

function readInstalledHash() {
    try {
        return JSON.parse(fs.readFileSync(SETUP_STAMP, 'utf8')).dependencyHash;
    } catch {
        return null;
    }
}

/** Installs dependencies on the first run and after they change. The stamp is written only after a complete install. */
async function installDependencies() {
    const dependencyHash = getDependencyHash();
    if (fs.existsSync(VITE_BIN) && readInstalledHash() === dependencyHash) return;

    console.log('Installing dependencies. This runs only when they are missing or have changed.');
    // npm run sets npm_execpath, so npm starts without a shell on every platform
    const npmCli = process.env.npm_execpath;
    const args = ['install', '--no-audit', '--no-fund'];
    const env = { ...process.env, npm_config_cache: process.env.npm_config_cache || path.resolve('.cache', 'npm') };
    const child = npmCli
        ? spawn(process.execPath, [npmCli, ...args], { stdio: 'inherit', env })
        : spawn(`npm ${args.join(' ')}`, { stdio: 'inherit', env, shell: true });

    let wasInterrupted = false;
    const interrupt = () => {
        wasInterrupted = true;
        child.kill();
    };
    process.on('SIGINT', interrupt);
    process.on('SIGBREAK', interrupt);
    const code = await new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', resolve);
    });
    process.off('SIGINT', interrupt);
    process.off('SIGBREAK', interrupt);

    if (wasInterrupted) throw new Error('Setup was interrupted. Run npm run dev again to resume.');
    if (code !== 0)
        throw new Error(`npm install failed with exit code ${code}. Fix the error above and run npm run dev again.`);
    fs.mkdirSync(path.dirname(SETUP_STAMP), { recursive: true });
    fs.writeFileSync(SETUP_STAMP, `${JSON.stringify({ dependencyHash })}\n`);
}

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
    await installDependencies();
    loadDotEnv(path.resolve('.env'));
    const host = process.env.HOST || '127.0.0.1';
    const requestedPort = Number.parseInt(process.env.PORT || '5173', 10);
    const basePort = Number.isFinite(requestedPort) && requestedPort > 0 ? requestedPort : 5173;
    const port = await resolvePort(host, basePort);

    if (port !== basePort) {
        console.log(`Port ${basePort} is busy, using port ${port} instead.`);
    }
    console.log(`Starting Monochrome dev server at http://${host}:${port}`);

    // Open the browser for a person at a terminal, not for scripts and CI
    const openArgs = process.stdout.isTTY && !process.env.CI ? ['--open'] : [];
    const viteArgs = ['--host', host, '--port', String(port), '--strictPort', ...openArgs, ...process.argv.slice(2)];
    const child = spawn(process.execPath, [VITE_BIN, ...viteArgs], { stdio: 'inherit', env: process.env });

    const stop = (signal) => {
        if (!child.killed) {
            child.kill(signal);
        }
    };

    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
        process.on(signal, () => stop(signal === 'SIGBREAK' ? 'SIGTERM' : signal));
    }

    child.on('exit', (code) => {
        process.exit(code ?? 0);
    });
}

main().catch((err) => {
    console.error(`Failed to start local dev server: ${err.message}`);
    process.exit(1);
});
