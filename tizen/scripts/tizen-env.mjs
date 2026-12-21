// Shared helpers for the Tizen packaging scripts.
// These scripts only wrap the existing Vite build; they never modify the web app.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const distDir = path.join(projectRoot, 'dist');
export const stagingDir = path.join(distDir, 'tizen-wgt');
export const releaseDir = path.join(projectRoot, 'release', 'tizen');
export const wgtPath = path.join(releaseDir, 'MonochromeMusic.wgt');
export const tizenConfigDir = path.join(projectRoot, 'tizen');

// Debug bridge coordination files. The token authenticates every bridge
// request; the marker is written into the staged index.html so packaging can
// refuse to sign a diagnostic build by accident.
export const debugTokenFile = path.join(distDir, 'tizen-debug.token');
export const debugMarker = '<meta name="tizen-debug-bridge" content="enabled" />';

export const APP_ID = 'MonoMusic1.Monochrome';
export const PACKAGE_ID = 'MonoMusic1';
export const APP_NAME = 'Monochrome Music';

export function fail(message) {
    console.error(`\n[ERROR] ${message}`);
    process.exit(1);
}

export function isFile(p) {
    try {
        return fs.statSync(p).isFile();
    } catch {
        return false;
    }
}

/**
 * Reads the shared debug-bridge token. The environment wins, then the token
 * file written next to the debug log.
 */
export function readDebugToken() {
    if (process.env.TIZEN_DEBUG_TOKEN) return process.env.TIZEN_DEBUG_TOKEN;
    try {
        return fs.readFileSync(debugTokenFile, 'utf8').trim() || null;
    } catch {
        return null;
    }
}

/**
 * Returns the shared token, optionally creating (and persisting) one when no
 * token exists yet. Everyone talking to the bridge resolves it the same way.
 */
export function resolveDebugToken({ create = false } = {}) {
    const existing = readDebugToken();
    if (existing) {
        if (create) writeDebugToken(existing);
        return existing;
    }
    if (!create) return null;
    const token = crypto.randomBytes(32).toString('hex');
    writeDebugToken(token);
    return token;
}

function writeDebugToken(token) {
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(debugTokenFile, token, { mode: 0o600 });
}

/**
 * Distinguishes "--serial" being absent (first connected device is fine) from
 * "--serial" being supplied without a value (always an error).
 */
export function parseSerialArg(args) {
    const index = args.indexOf('--serial');
    if (index < 0) return { present: false, serial: null };
    const value = args[index + 1];
    if (!value || value.startsWith('-')) return { present: true, serial: null };
    return { present: true, serial: value };
}

function where(exe) {
    const probe = process.platform === 'win32' ? 'where' : 'which';
    const r = spawnSync(probe, [exe], { encoding: 'utf8' });
    if (r.status !== 0) return null;
    return (
        (r.stdout || '')
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean)[0] || null
    );
}

export function findTizenStudio() {
    if (process.env.TIZEN_STUDIO) return process.env.TIZEN_STUDIO;
    const cli = findTizenCli();
    if (cli) return path.resolve(path.dirname(cli), '..', '..', '..');
    const fallback =
        process.platform === 'win32'
            ? 'C:\\tizen-studio'
            : path.join(process.env.HOME || '', 'tizen-studio');
    return fs.existsSync(fallback) ? fallback : null;
}

export function findTizenCli() {
    if (process.env.TIZEN_CLI) return process.env.TIZEN_CLI;
    const onPath = where(process.platform === 'win32' ? 'tizen.bat' : 'tizen');
    if (onPath) return onPath;
    const studio = process.env.TIZEN_STUDIO;
    const roots = studio
        ? [studio]
        : process.platform === 'win32'
          ? ['C:\\tizen-studio']
          : [path.join(process.env.HOME || '', 'tizen-studio')];
    for (const root of roots) {
        const p = path.join(root, 'tools', 'ide', 'bin', process.platform === 'win32' ? 'tizen.bat' : 'tizen');
        if (fs.existsSync(p)) return p;
    }
    return null;
}

export function findSdb() {
    if (process.env.SDB) return process.env.SDB;
    const onPath = where(process.platform === 'win32' ? 'sdb.exe' : 'sdb');
    if (onPath) return onPath;
    const studio = findTizenStudio();
    if (studio) {
        const p = path.join(studio, 'tools', process.platform === 'win32' ? 'sdb.exe' : 'sdb');
        if (fs.existsSync(p)) return p;
    }
    return null;
}

export function run(cmd, args, options = {}) {
    const r = spawnSync(cmd, args, { stdio: 'inherit', ...options });
    if (r.error) throw r.error;
    return r.status ?? 1;
}

export function capture(cmd, args, options = {}) {
    const r = spawnSync(cmd, args, { encoding: 'utf8', ...options });
    if (r.error) {
        // A timeout kills the child on purpose (e.g. stopping "sdb dlog" at the
        // end of a capture window). Callers that asked for a timeout get the
        // output collected so far; every other spawn failure still throws.
        const timedOut = Boolean(options.timeout) && (r.error.code === 'ETIMEDOUT' || r.signal === 'SIGTERM');
        if (!timedOut) throw r.error;
        return { status: 'timeout', stdout: r.stdout || '', stderr: r.stderr || '' };
    }
    return { status: r.status ?? 1, stdout: r.stdout || '', stderr: r.stderr || '' };
}

// On Windows the Tizen CLI is a .bat file. Invoking it through cmd.exe breaks
// paths containing spaces, so PowerShell runs it with proper quoting.
function powershellCommand(cli, args) {
    const quote = (value) => `'${String(value).replace(/'/g, "''")}'`;
    return `& ${quote(cli)} ${args.map(quote).join(' ')}; exit $LASTEXITCODE`;
}

function powershellArgs(cli, args) {
    return ['-NoProfile', '-NonInteractive', '-Command', powershellCommand(cli, args)];
}

export function runTizen(args, options = {}) {
    const cli = findTizenCli();
    if (!cli) throw new Error('Tizen CLI not found. Install Tizen Studio or set TIZEN_CLI.');
    if (process.platform === 'win32') {
        return run('powershell.exe', powershellArgs(cli, args), options);
    }
    return run(cli, args, options);
}

export function captureTizen(args, options = {}) {
    const cli = findTizenCli();
    if (!cli) throw new Error('Tizen CLI not found. Install Tizen Studio or set TIZEN_CLI.');
    if (process.platform === 'win32') {
        return capture('powershell.exe', powershellArgs(cli, args), options);
    }
    return capture(cli, args, options);
}

/** Reads the Tizen CLI security profile store (profiles.xml) if available. */
export function readSecurityProfiles() {
    const candidates = [
        path.join(process.env.USERPROFILE || process.env.HOME || '', 'tizen-studio-data', 'profile', 'profiles.xml'),
        path.join(process.env.HOME || '', 'tizen-studio-data', 'profile', 'profiles.xml'),
        'C:\\tizen-studio-data\\profile\\profiles.xml',
    ];
    const file = candidates.find(isFile);
    if (!file) return null;
    const xml = fs.readFileSync(file, 'utf8');
    const active = (xml.match(/<profiles[^>]*active="([^"]+)"/) || [])[1] || null;
    const profiles = [];
    const re = /<profile name="([^"]+)">([\s\S]*?)<\/profile>/g;
    let m;
    while ((m = re.exec(xml))) {
        const items = [];
        const itemRe = /<profileitem\b([^>]*)\/?>/g;
        let im;
        while ((im = itemRe.exec(m[2]))) {
            const attrs = im[1];
            const get = (name) => (attrs.match(new RegExp(`${name}="([^"]*)"`)) || [])[1] || '';
            items.push({ distributor: get('distributor'), key: get('key'), password: get('password') });
        }
        profiles.push({ name: m[1], items });
    }
    return { file, active, profiles };
}
