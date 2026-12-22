/**
 * Purpose: finds credentials before they are committed, or anywhere in the tracked files.
 * Inputs: the staged files, or every tracked file with --all. A line that ends in a comment with "public credential:"
 * and a reason is accepted.
 * Outputs: exit 0 when nothing is found, exit 1 with each file, line, and kind. Values are never printed.
 * Run: node scripts/check_secrets.mjs [--all]
 */

import { execFileSync } from 'node:child_process';

const MAX_FILE_BYTES = 1024 * 1024;
const PUBLIC_CREDENTIAL = /public credential: \S+/;
const FORBIDDEN_PATTERNS = [
    { name: 'AWS access key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
    { name: 'GitHub token', regex: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/ },
    { name: 'Slack token', regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
    { name: 'Google API key', regex: /\bAIza[A-Za-z0-9_-]{35}/ },
    { name: 'Live payment key', regex: /\b[rs]k_live_[A-Za-z0-9]{16,}/ },
    { name: 'npm token', regex: /\bnpm_[A-Za-z0-9]{36}\b/ },
    { name: 'Private key header', regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/ },
    { name: 'Legacy hardcoded upload key', regex: /if_youre_reading_this/ },
    {
        // A mix of letters and digits separates real values from words such as "expected-secret-key"
        name: 'Hardcoded credential',
        regex: /(?:secret|api_?key|client_?id|token|password)\w*['"]?\s*[:=]\s*['"](?=[^'"]*\d)(?=[^'"]*[a-z])[A-Za-z0-9+/=_]{16,}['"]/i,
    },
];

const git = (args, options) => execFileSync('git', args, { maxBuffer: 512 * 1024 * 1024, ...options });

/** Reads the staged content of every file, which can differ from the file on disk, through one Git process. */
function* readStaged(files) {
    const output = git(['cat-file', '--batch', '-Z'], { input: files.map((file) => `:${file}\0`).join('') });
    let offset = 0;
    for (const file of files) {
        const headerEnd = output.indexOf(0, offset);
        const size = Number(output.toString('utf8', offset, headerEnd).split(' ').at(-1));
        if (!Number.isInteger(size)) throw new Error(`Git could not read ${file}.`);
        yield [file, output.subarray(headerEnd + 1, headerEnd + 1 + size)];
        offset = headerEnd + 1 + size + 1;
    }
}

const isFullScan = process.argv.includes('--all');
const files = git(isFullScan ? ['ls-files', '-z'] : ['diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR'])
    .toString('utf8')
    .split('\0')
    .filter((file) => file && file !== 'scripts/check_secrets.mjs');

const findings = [];
for (const [file, bytes] of files.length ? readStaged(files) : []) {
    if (bytes.length > MAX_FILE_BYTES || bytes.includes(0)) continue;
    bytes
        .toString('utf8')
        .split('\n')
        .forEach((line, index) => {
            if (PUBLIC_CREDENTIAL.test(line)) return;
            for (const { name, regex } of FORBIDDEN_PATTERNS) {
                if (regex.test(line)) findings.push(`${file}:${index + 1}: ${name}`);
            }
        });
}

if (findings.length > 0) {
    console.error('Possible credentials found:');
    for (const finding of findings) console.error(`  - ${finding}`);
    process.exit(1);
}
console.log(`No credentials found in ${files.length} files.`);
