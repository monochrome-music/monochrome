#!/usr/bin/env node
// Installs the latest WGT, launches it, and captures a short window of device
// logs so runtime errors can be inspected. Use --logs <seconds> to change the
// capture duration (default 20).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectRoot, distDir, wgtPath, findSdb, capture, run, isFile, fail, parseSerialArg } from './tizen-env.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const logsIndex = args.indexOf('--logs');
const logSeconds = logsIndex >= 0 ? Number(args[logsIndex + 1]) || 20 : 20;

const serialArg = parseSerialArg(args);
if (serialArg.present && !serialArg.serial) {
    fail('--serial requires a device serial. Run "sdb devices" to list connected devices.');
}

if (!isFile(wgtPath)) fail('release/tizen/MonochromeMusic.wgt not found. Run "bun run package:tizen" first.');

// Resolve the target once so installation, launch and log capture all use the
// same serial (previously log capture could pick a different device).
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
const target = serialArg.serial ? devices.find((d) => d.serial === serialArg.serial) : devices[0];
if (!target) fail(`Serial "${serialArg.serial}" is not connected. Connected: ${devices.map((d) => d.serial).join(', ')}`);

// Forward the remaining options to the child scripts, but replace any
// --serial pair with the serial resolved above.
const childArgs = [];
for (let i = 0; i < args.length; i++) {
    if (args[i] === '--serial') {
        i += 1;
        continue;
    }
    childArgs.push(args[i]);
}
childArgs.push('--serial', target.serial);

console.log('\n[1/3] Installing the latest WGT...');
if (run(process.execPath, [path.join(scriptDir, 'install-tizen.mjs'), ...childArgs]) !== 0) {
    fail('Installation failed.');
}

console.log('\n[2/3] Launching the application...');
if (run(process.execPath, [path.join(scriptDir, 'launch-tizen.mjs'), ...childArgs]) !== 0) {
    fail('Launch failed.');
}

console.log(`\n[3/3] Capturing device logs for ${logSeconds}s...`);
let log;
try {
    log = capture(sdb, ['-s', target.serial, 'dlog'], { timeout: logSeconds * 1000, maxBuffer: 64 * 1024 * 1024 });
} catch (error) {
    fail(`Could not start "sdb dlog": ${error.message}`);
}

const text = `${log.stdout}\n${log.stderr}`;
fs.mkdirSync(distDir, { recursive: true });
const logFile = path.join(distDir, 'tizen-runtime.log');
fs.writeFileSync(logFile, text);
console.log(`Full device log saved to ${path.relative(projectRoot, logFile)}`);

// The timeout that stops dlog at the deadline is expected; a dlog that ends on
// its own with an error status is not. Diagnostics are saved either way.
if (log.status !== 'timeout' && log.status !== 0) {
    fail(`sdb dlog exited unexpectedly with status ${log.status}. See ${path.relative(projectRoot, logFile)}.`);
}

const interesting = text
    .split(/\r?\n/)
    .filter((line) => /error|exception|fail|warn|console|monochrome|MonoMusic1/i.test(line))
    .slice(-80);
console.log(interesting.length ? interesting.join('\n') : '(no error/warn/console lines found in the captured window)');
