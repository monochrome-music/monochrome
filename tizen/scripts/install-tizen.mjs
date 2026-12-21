#!/usr/bin/env node
// Installs the signed WGT on the first connected Tizen device (TV emulator or TV).
import { wgtPath, findSdb, capture, runTizen, isFile, fail, parseSerialArg } from './tizen-env.mjs';

const args = process.argv.slice(2);
const serialArg = parseSerialArg(args);
if (serialArg.present && !serialArg.serial) {
    fail('--serial requires a device serial. Run "sdb devices" to list connected devices.');
}
const argSerial = serialArg.serial;

if (!isFile(wgtPath)) fail('release/MonochromeMusic.wgt not found. Run "bun run package:tizen" first.');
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

if (devices.length === 0) {
    fail('No Tizen device connected. Start the TV emulator or connect a TV with "sdb connect <ip>:26101".');
}
const target = argSerial ? devices.find((d) => d.serial === argSerial) : devices[0];
if (!target) fail(`Serial "${argSerial}" is not connected. Connected: ${devices.map((d) => d.serial).join(', ')}`);

console.log(`Installing ${wgtPath}`);
console.log(`Target: ${target.serial}${target.name ? ` (${target.name})` : ''}`);

const status = runTizen(['install', '-n', wgtPath, '-s', target.serial]);
if (status !== 0) fail(`tizen install failed with exit code ${status}.`);
console.log('Install command finished. Launch with: bun run launch:tizen');
