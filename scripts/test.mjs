/**
 * Purpose: Cross-platform Vitest runner ensuring local Playwright browser cache and optional headless mode on Windows, macOS, and Linux.
 * Inputs: Optional --headless or --watch flags and additional Vitest arguments.
 * Outputs: Exit code from Vitest test execution.
 * Run: npm test | npm run test:headless
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const vitestArgs = [];
let headless = process.env.HEADLESS === 'true';

for (const arg of args) {
    if (arg === '--headless') {
        headless = true;
    } else {
        vitestArgs.push(arg);
    }
}

const env = { ...process.env };
if (headless) {
    env.HEADLESS = 'true';
}

const localBrowsers = path.resolve('.cache', 'playwright');
if (!env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync(localBrowsers)) {
    env.PLAYWRIGHT_BROWSERS_PATH = localBrowsers;
}

const isWatch = vitestArgs.includes('--watch') || vitestArgs.includes('watch');
const filteredArgs = vitestArgs.filter((arg) => arg !== '--watch');
const cmdArgs = isWatch ? [...filteredArgs] : ['run', ...filteredArgs];

const vitestBin = path.resolve('node_modules', 'vitest', 'vitest.mjs');
const child = spawn(process.execPath, [vitestBin, ...cmdArgs, '--config=vite.config.ts'], {
    stdio: 'inherit',
    env,
});

child.on('exit', (code) => {
    process.exit(code ?? 0);
});
