#!/usr/bin/env node
// Stages the existing Monochrome production build as a Tizen TV web app.
// It runs the original Vite build, then copies dist -> dist/tizen-wgt and adds
// only the Tizen packaging files (config.xml + icon). The web app itself is
// not modified; the staged index.html only has its <base href> normalised.
import fs from 'node:fs';
import path from 'node:path';
import {
    projectRoot,
    distDir,
    stagingDir,
    tizenConfigDir,
    debugMarker,
    debugTokenFile,
    resolveDebugToken,
    isFile,
    run,
    fail,
} from './tizen-env.mjs';

const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
const errors = [];
const warnings = [];
const checks = [];

const argv = process.argv.slice(2);
const argValue = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : null;
};
const debugBridge = argv.includes('--debug') || /^(1|true)$/i.test(process.env.TIZEN_DEBUG || '');
const debugHost = argValue('--debug-host') || process.env.TIZEN_DEBUG_HOST || '10.0.2.2';
const debugPort = argValue('--debug-port') || process.env.TIZEN_DEBUG_PORT || '8787';

// Tizen-only diagnostics: reports console/network/long-task/memory data to the
// host debug server. Injected into the staged copy only, never into the source.
function debugClient(host, port, token) {
    const endpoint = `http://${host}:${port}`;
    return `
(() => {
  const HOST = ${JSON.stringify(endpoint)};
  const TOKEN = ${JSON.stringify(token)};
  const AUTH = { Authorization: 'Bearer ' + TOKEN };
  const pending = [];
  const originalFetch = window.fetch.bind(window);
  const safe = (value) => { try { return typeof value === 'string' ? value : JSON.stringify(value); } catch { return String(value); } };
  const send = (type, data) => { pending.push({ type, data }); };
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
    const original = console[level].bind(console);
    console[level] = (...args) => { try { send('console.' + level, args.map(safe)); } catch {} original(...args); };
  }
  window.addEventListener('error', (e) => send('error', { message: e.message, source: e.filename, line: e.lineno, column: e.colno, stack: e.error && e.error.stack }));
  window.addEventListener('unhandledrejection', (e) => { const r = e.reason; send('rejection', { reason: String(r), stack: r && r.stack }); });
  window.fetch = async (...args) => {
    const input = args[0];
    const url = typeof input === 'string' ? input : input && input.url;
    const started = performance.now();
    try {
      const response = await originalFetch(...args);
      const ms = Math.round(performance.now() - started);
      if (response.status >= 400 || ms > 2000) send('fetch', { url, status: response.status, ms });
      return response;
    } catch (error) {
      send('fetch-error', { url, ms: Math.round(performance.now() - started), error: String(error) });
      throw error;
    }
  };
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) if (entry.duration >= 50) send('longtask', { duration: Math.round(entry.duration), start: Math.round(entry.startTime) });
    }).observe({ entryTypes: ['longtask'] });
  } catch {}
  const flush = () => {
    if (!pending.length) return;
    const batch = pending.splice(0, pending.length);
    originalFetch(HOST + '/log', { method: 'POST', headers: { 'Content-Type': 'text/plain', ...AUTH }, body: JSON.stringify(batch) }).catch(() => {});
  };
  setInterval(flush, 1000);
  setInterval(async () => {
    try {
      const response = await originalFetch(HOST + '/cmd', { cache: 'no-store', headers: AUTH });
      if (!response.ok) return;
      const job = await response.json();
      if (!job || !job.js) return;
      let value;
      try { value = await (0, eval)(job.js); } catch (error) { value = 'EVAL ERROR: ' + ((error && error.stack) || error); }
      originalFetch(HOST + '/result', { method: 'POST', headers: { 'Content-Type': 'text/plain', ...AUTH }, body: JSON.stringify({ id: job.id, cmd: job.js, value: safe(value) }) }).catch(() => {});
    } catch {}
  }, 1500);
  const snapshot = (kind) => {
    const nav = performance.getEntriesByType('navigation')[0];
    const paints = performance.getEntriesByType('paint');
    const memory = performance.memory;
    send(kind, {
      href: location.href,
      title: document.title,
      ua: navigator.userAgent,
      domNodes: document.getElementsByTagName('*').length,
      domContentLoaded: Math.round(nav ? nav.domContentLoadedEventEnd : 0),
      load: Math.round(nav ? nav.loadEventEnd : 0),
      paints: paints.map((p) => ({ name: p.name, t: Math.round(p.startTime) })),
      memory: memory ? { used: memory.usedJSHeapSize, total: memory.totalJSHeapSize, limit: memory.jsHeapSizeLimit } : null
    });
  };
  window.addEventListener('load', () => { snapshot('startup'); flush(); });
  setInterval(() => {
    const memory = performance.memory;
    if (memory) send('memory', { used: memory.usedJSHeapSize, total: memory.totalJSHeapSize });
  }, 5000);
  send('bridge', { started: Date.now(), href: location.href });
  flush();
})();
`;
}

function check(name, ok, detail = '') {
    checks.push({ name, ok, detail });
    if (!ok) errors.push(`${name}${detail ? `: ${detail}` : ''}`);
    console.log(`${ok ? '  [OK]  ' : '  [FAIL]'} ${name}${detail ? ` - ${detail}` : ''}`);
}

function warn(message) {
    warnings.push(message);
    console.log(`  [WARN] ${message}`);
}

function walk(dir, filter = () => true, out = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, filter, out);
        else if (filter(full)) out.push(full);
    }
    return out;
}

function dirSize(dir) {
    return walk(dir).reduce((sum, f) => sum + fs.statSync(f).size, 0);
}

function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

console.log('== Monochrome Music - Tizen staging build ==');
console.log(`   project: ${projectRoot}`);
console.log(`   version: ${pkg.version}`);

// ---------------------------------------------------------------------------
// 1. Existing production Vite build
// ---------------------------------------------------------------------------
const viteBin = path.join(projectRoot, 'node_modules', 'vite', 'bin', 'vite.js');
if (!isFile(viteBin)) fail('Dependencies are missing. Run "bun install" (or "npm install") first.');

console.log('\n[1/5] Running the existing Vite production build...');
const buildStatus = run(process.execPath, [viteBin, 'build'], { cwd: projectRoot });
if (buildStatus !== 0) fail(`vite build failed with exit code ${buildStatus}`);
if (!isFile(path.join(distDir, 'index.html'))) fail('Vite build did not produce dist/index.html');

// Same step as the project's "postbuild" script: copy extensions when present.
const extensionsSrc = path.join(projectRoot, 'extensions');
if (fs.existsSync(extensionsSrc)) {
    const extensionsDest = path.join(distDir, 'Monochrome', 'extensions');
    fs.mkdirSync(extensionsDest, { recursive: true });
    fs.cpSync(extensionsSrc, extensionsDest, { recursive: true });
    console.log(`      extensions copied to ${path.relative(projectRoot, extensionsDest)}`);
}

// ---------------------------------------------------------------------------
// 2. Stage the production output
// ---------------------------------------------------------------------------
console.log('\n[2/5] Creating the Tizen staging directory...');
fs.rmSync(stagingDir, { recursive: true, force: true });
function copyTree(src, dest) {
    const rel = path.relative(distDir, src);
    // Never copy the staging directory into itself.
    if (rel === 'tizen-wgt' || rel.startsWith(`tizen-wgt${path.sep}`)) return;
    // Debug-bridge credentials must never end up in a package.
    if (src === debugTokenFile) return;
    // Build tooling output, not an application resource.
    if (rel === path.join('assets', 'bundle-stats.html')) return;
    if (rel.endsWith('.map')) return;
    const stat = fs.statSync(src);
    if (stat.isDirectory()) {
        fs.mkdirSync(dest, { recursive: true });
        for (const entry of fs.readdirSync(src)) copyTree(path.join(src, entry), path.join(dest, entry));
    } else if (stat.isFile()) {
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(src, dest);
    }
}
copyTree(distDir, stagingDir);
console.log(`      staged ${path.relative(projectRoot, stagingDir)}`);

// ---------------------------------------------------------------------------
// 3. Add Tizen packaging files
// ---------------------------------------------------------------------------
console.log('\n[3/5] Adding Tizen configuration and icon...');
const configSrc = path.join(tizenConfigDir, 'config.xml');
const iconSrc = path.join(tizenConfigDir, 'icon.png');
if (!isFile(configSrc)) fail(`Missing ${path.relative(projectRoot, configSrc)}`);
if (!isFile(iconSrc)) fail(`Missing ${path.relative(projectRoot, iconSrc)}`);
fs.copyFileSync(configSrc, path.join(stagingDir, 'config.xml'));
fs.copyFileSync(iconSrc, path.join(stagingDir, 'icon.png'));

// The original index.html hardcodes <base href="/">. Vite already rewrites
// asset URLs for base './', so normalising the base tag makes the packaged app
// work from any Tizen origin/path (http://localhost, file://, sub-directory).
const indexPath = path.join(stagingDir, 'index.html');
let indexHtml = fs.readFileSync(indexPath, 'utf8');
const baseBefore = indexHtml;
indexHtml = indexHtml.replace(/<base\s+href="\/"\s*\/?>/i, '<base href="./" />');
if (indexHtml === baseBefore) {
    warn('index.html has no <base href="/">; nothing to normalise');
} else {
    console.log('      normalised <base href="/"> to <base href="./"> in the staged copy');
}

// Tizen TV compatibility layer: D-pad spatial navigation over the existing UI.
const navigationSrc = path.join(tizenConfigDir, 'tv-navigation.js');
if (!isFile(navigationSrc)) fail(`Missing ${path.relative(projectRoot, navigationSrc)}`);
fs.copyFileSync(navigationSrc, path.join(stagingDir, 'tizen-tv-navigation.js'));
{
    const tag = '<script defer src="./tizen-tv-navigation.js"></script>';
    const before = indexHtml;
    indexHtml = indexHtml.replace(/(<script\b[^>]*\btype="module")/i, `${tag}\n$1`);
    if (indexHtml === before) indexHtml = indexHtml.replace('</body>', `${tag}\n</body>`);
    console.log('      added Tizen TV remote-navigation layer');
}

if (debugBridge) {
    // The token is shared with debug-server/debug-cmd via TIZEN_DEBUG_TOKEN or
    // dist/tizen-debug.token; packaging refuses this marker without --allow-debug.
    const token = resolveDebugToken({ create: true });
    const tag = `<script>${debugClient(debugHost, debugPort, token)}</script>`;
    const before = indexHtml;
    indexHtml = indexHtml.replace(/(<script\b[^>]*\btype="module")/i, `${tag}\n$1`);
    if (indexHtml === before) indexHtml = indexHtml.replace('</body>', `${tag}\n</body>`);
    indexHtml = indexHtml.includes('</head>')
        ? indexHtml.replace('</head>', `    ${debugMarker}\n</head>`)
        : `${debugMarker}\n${indexHtml}`;
    console.log(`      injected the Tizen debug bridge (host ${debugHost}:${debugPort})`);
    warn('Tizen debug bridge enabled - this staging build is for diagnostics only, not for release');
}
fs.writeFileSync(indexPath, indexHtml);

// ---------------------------------------------------------------------------
// 4. Validate resources referenced by the packaged application
// ---------------------------------------------------------------------------
console.log('\n[4/5] Validating staged resources...');

const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;
function validateReference(raw, fromFile, { strict = true } = {}) {
    const value = raw.trim();
    if (!value || EXTERNAL.test(value) || value.startsWith('{{')) return;
    const clean = value.split('#')[0].split('?')[0];
    if (!clean) return;
    const resolved = clean.startsWith('/')
        ? path.join(stagingDir, clean.slice(1))
        : path.resolve(path.dirname(fromFile), clean);
    if (!fs.existsSync(resolved)) {
        const message = `missing resource "${value}" referenced by ${path.relative(stagingDir, fromFile)}`;
        if (strict) errors.push(message);
        else warn(message);
    }
}

// HTML: every src="..." plus href="..." on <link>. The startup document is
// strict; auxiliary pages (discord.html, challenge.html, ...) only warn.
const htmlFiles = walk(stagingDir, (f) => f.endsWith('.html'));
for (const file of htmlFiles) {
    const strict = path.basename(file) === 'index.html';
    const html = fs.readFileSync(file, 'utf8');
    const tagRe = /<([a-zA-Z][\w:-]*)\b[^>]*>/g;
    let tag;
    while ((tag = tagRe.exec(html))) {
        const tagName = tag[1].toLowerCase();
        const attrRe = /\b(src|href)="([^"]*)"/g;
        let attr;
        while ((attr = attrRe.exec(tag[0]))) {
            if (attr[1] === 'src' || tagName === 'link') validateReference(attr[2], file, { strict });
        }
    }
}

// CSS: url(...) references.
for (const file of walk(stagingDir, (f) => f.endsWith('.css'))) {
    const css = fs.readFileSync(file, 'utf8');
    const urlRe = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;
    let m;
    while ((m = urlRe.exec(css))) validateReference(m[2], file);
}

// PWA manifest icons.
const manifestPath = path.join(stagingDir, 'manifest.json');
if (isFile(manifestPath)) {
    try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        for (const icon of manifest.icons || []) validateReference(icon.src, manifestPath);
    } catch (e) {
        errors.push(`manifest.json is not valid JSON: ${e.message}`);
    }
}

// Service worker importScripts + precache entries.
const swPath = path.join(stagingDir, 'sw.js');
if (isFile(swPath)) {
    const sw = fs.readFileSync(swPath, 'utf8');
    const importRe = /importScripts\(([^)]*)\)/g;
    let m;
    while ((m = importRe.exec(sw))) {
        for (const part of m[1].matchAll(/['"]([^'"]+)['"]/g)) validateReference(part[1], swPath);
    }
    for (const part of sw.matchAll(/url:\s*["']([^"']+)["']/g)) validateReference(part[1], swPath);
}

// Tizen config essentials (full schema validation happens in tizen package).
const configXml = fs.readFileSync(path.join(stagingDir, 'config.xml'), 'utf8');
const configChecks = [
    ['<widget> root element', /<widget\b/],
    ['TV profile', /<tizen:profile\s+name="tv"\s*\/>/],
    ['application id', /<tizen:application\b[^>]*\bid="MonoMusic1\.Monochrome"/],
    ['package id', /<tizen:application\b[^>]*\bpackage="MonoMusic1"/],
    ['startup document', /<content\s+src="index.html"\s*\/>/],
    ['application name', /<name>Monochrome Music<\/name>/],
    ['application icon', /<icon\s+src="icon\.png"\s*\/>/],
    ['internet privilege', /http:\/\/tizen\.org\/privilege\/internet/],
    ['external network access', /<access\s+origin="\*"\s+subdomains="true"\s*\/>/],
    ['landscape orientation', /screen-orientation="landscape"/],
    ['remote key events', /hwkey-event="enable"/],
];
for (const [name, re] of configChecks) check(`config.xml: ${name}`, re.test(configXml));

check('icon.png is a real file', isFile(path.join(stagingDir, 'icon.png')));
check('index.html exists in the package root', isFile(path.join(stagingDir, 'index.html')));
check('Tizen TV navigation layer present', isFile(path.join(stagingDir, 'tizen-tv-navigation.js')));
check('no bundle-stats.html', !isFile(path.join(stagingDir, 'assets', 'bundle-stats.html')));
check('no sourcemaps', walk(stagingDir, (f) => f.endsWith('.map')).length === 0);
check('no node_modules', !fs.existsSync(path.join(stagingDir, 'node_modules')));
check('no .git directory', !fs.existsSync(path.join(stagingDir, '.git')));
// Internal route anchors (e.g. <a href="/library">) are part of the app and are
// left untouched; only resource-bearing attributes must stay relative.
check('no absolute local resource URLs in index.html', !/\bsrc="\/(?!\/)/.test(indexHtml));

// ---------------------------------------------------------------------------
// 5. Report
// ---------------------------------------------------------------------------
console.log('\n[5/5] Build verification');
const fileCount = walk(stagingDir).length;
const size = dirSize(stagingDir);
console.log(`      files: ${fileCount}`);
console.log(`      size:  ${formatBytes(size)}`);

const report = [
    'Monochrome Music - Tizen staging build report',
    `date: ${new Date().toISOString()}`,
    `version: ${pkg.version}`,
    `staging: ${stagingDir}`,
    `files: ${fileCount}`,
    `size: ${formatBytes(size)}`,
    '',
    ...checks.map((c) => `${c.ok ? 'OK  ' : 'FAIL'} ${c.name}${c.detail ? ` - ${c.detail}` : ''}`),
    ...(warnings.length ? ['', ...warnings.map((w) => `WARN ${w}`)] : []),
    ...(errors.length ? ['', ...errors.map((e) => `ERROR ${e}`)] : []),
    '',
];
fs.writeFileSync(path.join(distDir, 'tizen-build-report.txt'), report.join('\n'));

if (errors.length) {
    console.error(`\nBuild validation failed with ${errors.length} error(s):`);
    for (const e of errors) console.error(` - ${e}`);
    process.exit(1);
}

console.log('\nStaging build OK. Next: bun run package:tizen (or npm run package:tizen)');
