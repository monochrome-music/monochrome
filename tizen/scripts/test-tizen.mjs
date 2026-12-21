#!/usr/bin/env node
// Installs the latest WGT, launches it, and captures a short window of device
// logs so runtime errors can be inspected. Use --logs <seconds> to change the
// capture duration (default 20).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectRoot, distDir, wgtPath, findSdb, capture, run, isFile, fail } from './tizen-env.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const logsIndex = args.indexOf('--logs');
const logSeconds = logsIndex >= 0 ? Number(args[logsIndex + 1]) || 20 : 20;

if (!isFile(wgtPath)) fail('release/tizen/MonochromeMusic.wgt not found. Run "bun run package:tizen" first.');

console.log('\n[1/3] Installing the latest WGT...');
if (run(process.execPath, [path.join(scriptDir, 'install-tizen.mjs'), ...args]) !== 0) {
    fail('Installation failed.');
}

console.log('\n[2/3] Launching the application...');
if (run(process.execPath, [path.join(scriptDir, 'launch-tizen.mjs'), ...args]) !== 0) {
    fail('Launch failed.');
}

console.log(`\n[3/3] Capturing device logs for ${logSeconds}s...`);
const sdb = findSdb();
if (!sdb) fail('sdb not found. Install Tizen Studio or set SDB.');

const devices = capture(sdb, ['devices']).stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^List of devices/.test(l) && !/^\*/.test(l))
    .map((l) => {
        const [serial, state, name] = l.split(/\s+/);
        return { serial, state, name };
    })
    .filter((d) => d.serial && d.state === 'device');
if (devices.length === 0) fail('No Tizen device connected.');
const target = devices[0];

const log = capture(sdb, ['-s', target.serial, 'dlog'], { timeout: logSeconds * 1000, maxBuffer: 64 * 1024 * 1024 });
const text = `${log.stdout}\n${log.stderr}`;
fs.mkdirSync(distDir, { recursive: true });
const logFile = path.join(distDir, 'tizen-runtime.log');
fs.writeFileSync(logFile, text);
console.log(`Full device log saved to ${path.relative(projectRoot, logFile)}`);

const interesting = text
    .split(/\r?\n/)
    .filter((line) => /error|exception|fail|warn|console|monochrome|MonoMusic1/i.test(line))
    .slice(-80);
console.log(interesting.length ? interesting.join('\n') : '(no error/warn/console lines found in the captured window)');
