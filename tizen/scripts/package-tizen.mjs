#!/usr/bin/env node
// Packages the staged Tizen web app into a signed WGT and places it in release/.
// Requires the Tizen CLI + a configured certificate profile. If signing is not
// possible, it fails loudly instead of pretending an unsigned zip is a WGT.
import fs from 'node:fs';
import path from 'node:path';
import {
    projectRoot,
    stagingDir,
    releaseDir,
    wgtPath,
    debugMarker,
    findTizenCli,
    findTizenStudio,
    runTizen,
    captureTizen,
    readSecurityProfiles,
    isFile,
    fail,
} from './tizen-env.mjs';

const args = process.argv.slice(2);
const argProfile = (() => {
    const i = args.indexOf('--profile');
    return i >= 0 ? args[i + 1] : null;
})();
const allowDebug = args.includes('--allow-debug');

console.log('== Monochrome Music - Tizen WGT packaging ==');

// ---------------------------------------------------------------------------
// 1. Prerequisites
// ---------------------------------------------------------------------------
if (!isFile(path.join(stagingDir, 'index.html')) || !isFile(path.join(stagingDir, 'config.xml'))) {
    fail('Tizen staging directory is missing or incomplete. Run "bun run build:tizen" (or "npm run build:tizen") first.');
}

// Refuse to sign a diagnostic build (build:tizen --debug) by accident.
const stagedIndex = fs.readFileSync(path.join(stagingDir, 'index.html'), 'utf8');
if (stagedIndex.includes(debugMarker)) {
    if (!allowDebug) {
        fail(
            'The staged build contains the Tizen debug bridge (build:tizen:debug). ' +
                'Rebuild with "bun run build:tizen" or pass --allow-debug to package it anyway.'
        );
    }
    console.log('   [WARN] Packaging a debug build (--allow-debug). Do not distribute this WGT.');
}

const tizenCli = findTizenCli();
if (!tizenCli) {
    fail(
        'Tizen CLI not found. Install Tizen Studio (with the TV extensions) or set TIZEN_CLI to the tizen executable.'
    );
}
console.log(`   Tizen CLI: ${tizenCli}`);

const studio = findTizenStudio();
if (!studio) {
    fail('Tizen Studio installation not found. Set TIZEN_STUDIO to the Tizen Studio directory.');
}
console.log(`   Tizen Studio: ${studio}`);

const platformsDir = path.join(studio, 'platforms');
const tvPlatform = fs.existsSync(platformsDir)
    ? fs
          .readdirSync(platformsDir)
          .flatMap((version) =>
              fs
                  .readdirSync(path.join(platformsDir, version), { withFileTypes: true })
                  .filter((e) => e.isDirectory() && /tv/i.test(e.name))
                  .map((e) => path.join(platformsDir, version, e.name))
          )
    : [];
if (tvPlatform.length === 0) {
    fail('No Samsung TV platform found in Tizen Studio. Install the TV extension with the Tizen package manager.');
}
console.log(`   TV platform: ${tvPlatform[0]}`);

// ---------------------------------------------------------------------------
// 2. Certificate profile
// ---------------------------------------------------------------------------
const profileStore = readSecurityProfiles();
let profile = argProfile || process.env.TIZEN_PROFILE || profileStore?.active || null;
if (!profile) {
    fail(
        'No certificate profile is configured. Create one with "tizen certificate" (see tizen/README.md) or pass --profile <name>.'
    );
}
console.log(`   Certificate profile: ${profile}`);

const profileInfo = profileStore?.profiles.find((p) => p.name === profile);
if (!profileInfo) {
    fail(`Certificate profile "${profile}" was not found in ${profileStore?.file || 'profiles.xml'}.`);
}
for (const item of profileInfo.items.filter((i) => i.key)) {
    if (!isFile(item.key)) fail(`Certificate key file is missing for profile "${profile}": ${item.key}`);
    if (item.password && !isFile(item.password)) {
        fail(`Certificate password file is missing for profile "${profile}": ${item.password}`);
    }
}
if (!profileInfo.items.some((i) => i.key)) {
    fail(`Certificate profile "${profile}" has no key files configured.`);
}

// Show the CLI's own view too (also validates that the CLI can read the store).
const list = captureTizen(['security-profiles', 'list']);
if (list.stdout.trim()) console.log(list.stdout.trim().split('\n').map((l) => `   ${l}`).join('\n'));

// ---------------------------------------------------------------------------
// 3. Package
// ---------------------------------------------------------------------------
console.log('\nPackaging (tizen package -t wgt)...');
fs.mkdirSync(releaseDir, { recursive: true });
// Remove every older package so a failed run can never be mistaken for a fresh one.
for (const entry of fs.readdirSync(releaseDir)) {
    if (entry.toLowerCase().endsWith('.wgt')) {
        fs.rmSync(path.join(releaseDir, entry), { force: true });
    }
}

const status = runTizen([
    'package',
    '-t',
    'wgt',
    '-s',
    profile,
    '-o',
    releaseDir,
    '--',
    stagingDir,
]);

if (status !== 0) {
    fail(
        `tizen package failed with exit code ${status}. ` +
            'Check the certificate profile and the output above.'
    );
}

// tizen package may name the output after the staging folder; normalise it.
const produced = fs
    .readdirSync(releaseDir)
    .filter((f) => f.toLowerCase().endsWith('.wgt'))
    .map((f) => path.join(releaseDir, f));
if (produced.length === 1 && produced[0] !== wgtPath) {
    fs.renameSync(produced[0], wgtPath);
}
if (!isFile(wgtPath)) {
    fail('tizen package reported success but no .wgt file was produced.');
}

// ---------------------------------------------------------------------------
// 4. Verify the WGT archive and its signature
// ---------------------------------------------------------------------------
function listZipEntries(buf) {
    let eocd = -1;
    const stop = Math.max(0, buf.length - (0xffff + 22));
    for (let i = buf.length - 22; i >= stop; i--) {
        if (buf.readUInt32LE(i) === 0x06054b50) {
            eocd = i;
            break;
        }
    }
    if (eocd < 0) throw new Error('not a ZIP archive (no end-of-central-directory record)');
    const count = buf.readUInt16LE(eocd + 10);
    const cdOffset = buf.readUInt32LE(eocd + 16);
    const entries = [];
    let p = cdOffset;
    for (let i = 0; i < count; i++) {
        if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('corrupt ZIP central directory');
        const compressedSize = buf.readUInt32LE(p + 20);
        const uncompressedSize = buf.readUInt32LE(p + 24);
        const nameLen = buf.readUInt16LE(p + 28);
        const extraLen = buf.readUInt16LE(p + 30);
        const commentLen = buf.readUInt16LE(p + 32);
        const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
        entries.push({ name, compressedSize, uncompressedSize });
        p += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
}

const buf = fs.readFileSync(wgtPath);
const entries = listZipEntries(buf);
const names = new Set(entries.map((e) => e.name));
const signatures = [...names].filter((n) => /signature\d*\.xml$/i.test(n));

const required = ['config.xml', 'index.html', 'icon.png'];
const missing = required.filter((n) => !names.has(n));
if (missing.length) fail(`WGT is missing required entries: ${missing.join(', ')}`);
if (signatures.length === 0) {
    fail('WGT contains no signature XML. It is unsigned and cannot be installed on a TV.');
}
const forbidden = [...names].filter(
    (n) => n.includes('node_modules/') || n.startsWith('.git/') || n.endsWith('bundle-stats.html')
);
if (forbidden.length) fail(`WGT contains development files: ${forbidden.slice(0, 5).join(', ')}`);

console.log('\nWGT verification:');
console.log(`  file:        ${path.relative(projectRoot, wgtPath)}`);
console.log(`  size:        ${(buf.length / (1024 * 1024)).toFixed(2)} MiB`);
console.log(`  entries:     ${entries.length}`);
console.log(`  signatures:  ${signatures.join(', ')}`);
console.log(`  startup:     ${names.has('index.html') ? 'index.html present' : 'MISSING'}`);
console.log(`  config:      ${names.has('config.xml') ? 'config.xml present' : 'MISSING'}`);
console.log('\nWGT package OK. Install it with: bun run install:tizen (or npm run install:tizen)');
