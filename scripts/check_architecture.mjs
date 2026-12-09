/**
 * Purpose: Verify module boundary rules and check for circular import cycles across frontend modules.
 * Inputs: JavaScript and TypeScript source files under js/.
 * Outputs: Exit 0 when architectural rules pass, exit 1 with violations listed.
 * Run: node scripts/check_architecture.mjs
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('js');
const IMPORT_RE = /(?:import|export)\s+(?:[^'"]*?from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;

const PURE_LEAF_FILES = new Set([
    'js/ui/components/dialogs.ts',
    'js/ui/components/custom-select.ts',
    'js/ui/components/tooltip.ts',
    'js/ui/components/color-picker.ts',
    'js/ui/components/disclosure.ts',
    'js/ui/components/index.ts',
    'js/notifications.js',
    'js/security.js',
    'js/mediaUpload.js',
]);

const FORBIDDEN_DOWNWARD_TARGETS = new Set([
    'js/app.js',
    'js/ui.js',
    'js/settings.js',
    'js/player.js',
    'js/events.js',
]);

function walk(dir, results = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'tests' || entry.name === '__screenshots__' || entry.name === 'node_modules') {
            continue;
        }
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            walk(full, results);
        } else if (/\.(js|ts|mjs)$/.test(entry.name)) {
            results.push(full);
        }
    }
    return results;
}

function resolveRelativeImport(fromFile, specifier) {
    if (!specifier.startsWith('.')) return null;
    const baseDir = path.dirname(fromFile);
    const candidateBase = path.resolve(baseDir, specifier);
    const candidates = [
        candidateBase,
        `${candidateBase}.js`,
        `${candidateBase}.ts`,
        `${candidateBase}.mjs`,
        candidateBase.replace(/\.js$/, '.ts'),
        candidateBase.replace(/\.ts$/, '.js'),
        path.join(candidateBase, 'index.js'),
        path.join(candidateBase, 'index.ts'),
    ];
    for (const candidate of candidates) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            return path.relative(process.cwd(), candidate).replace(/\\/g, '/');
        }
    }
    return null;
}

function findCycles(graph) {
    const visited = new Set();
    const stack = new Set();
    const cycles = [];

    function dfs(node, trail) {
        visited.add(node);
        stack.add(node);
        const deps = graph.get(node) || [];
        for (const dep of deps) {
            if (stack.has(dep)) {
                const startIdx = trail.indexOf(dep);
                cycles.push([...trail.slice(startIdx), dep]);
            } else if (!visited.has(dep)) {
                dfs(dep, [...trail, dep]);
            }
        }
        stack.delete(node);
    }

    for (const node of graph.keys()) {
        if (!visited.has(node)) {
            dfs(node, [node]);
        }
    }
    return cycles;
}

function main() {
    if (!fs.existsSync(ROOT)) {
        console.error('Missing js/ directory.');
        process.exit(1);
    }

    const files = walk(ROOT);
    const graph = new Map();
    const boundaryViolations = [];

    for (const file of files) {
        const rel = path.relative(process.cwd(), file).replace(/\\/g, '/');
        const source = fs.readFileSync(file, 'utf8');
        const deps = [];

        IMPORT_RE.lastIndex = 0;
        let match;
        while ((match = IMPORT_RE.exec(source)) !== null) {
            const spec = match[1] || match[2];
            const target = resolveRelativeImport(file, spec);
            if (!target) continue;
            deps.push(target);

            if (PURE_LEAF_FILES.has(rel) && FORBIDDEN_DOWNWARD_TARGETS.has(target)) {
                boundaryViolations.push(`${rel} must not depend on orchestrator module ${target}`);
            }
        }
        graph.set(rel, deps);
    }

    const cycles = findCycles(graph);
    if (boundaryViolations.length > 0) {
        console.error('Architecture boundary violations:');
        for (const v of boundaryViolations) {
            console.error(`  - ${v}`);
        }
        process.exit(1);
    }

    if (cycles.length > 0) {
        console.error(`Circular import cycles detected (${cycles.length}):`);
        for (const cycle of cycles) {
            console.error(`  - ${cycle.join(' -> ')}`);
        }
        process.exit(1);
    }

    console.log(`Architecture check passed across ${files.length} source files (0 boundary errors, 0 cycles).`);
}

main();
