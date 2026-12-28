#!/usr/bin/env node
// Launches Monochrome Music on the first connected Tizen device.
import { findSdb, capture, runTizen, APP_ID, fail, parseSerialArg } from './tizen-env.mjs';

const args = process.argv.slice(2);
const serialArg = parseSerialArg(args);
if (serialArg.present && !serialArg.serial) {
    fail('--serial requires a device serial. Run "sdb devices" to list connected devices.');
}
const argSerial = serialArg.serial;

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
if (!target) fail(`Serial "${argSerial}" is not connected.`);

console.log(`Launching ${APP_ID} on ${target.serial}${target.name ? ` (${target.name})` : ''}`);
// "tizen run" resolves the device by target name; passing the serial hits a
// NullPointerException in the CLI.
const targetArgs = target.name ? ['-t', target.name] : ['-s', target.serial];
const status = runTizen(['run', '-p', APP_ID, ...targetArgs]);
if (status !== 0) fail(`tizen run failed with exit code ${status}. Is the package installed?`);
console.log('Launch command finished.');
