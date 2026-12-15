import { execSync } from 'node:child_process';
import fs from 'node:fs';

const FORBIDDEN_PATTERNS = [
    { name: 'AWS access key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
    { name: 'GitHub token', regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/ },
    { name: 'Slack token', regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
    { name: 'Private key header', regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/ },
    { name: 'Legacy hardcoded upload key', regex: /if_youre_reading_this/ },
];

const stagedListRaw = execSync('git diff --cached --name-only --diff-filter=ACMR', {
    encoding: 'utf8',
});
const stagedFiles = stagedListRaw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((file) => !file.startsWith('.githooks/') && file !== 'scripts/check_secrets.mjs');

const findings = [];
for (const file of stagedFiles) {
    if (!fs.existsSync(file)) continue;
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 1024 * 1024) continue;
    const content = fs.readFileSync(file, 'utf8');
    for (const pattern of FORBIDDEN_PATTERNS) {
        if (pattern.regex.test(content)) {
            findings.push(`${file}: matched ${pattern.name}`);
        }
    }
}

if (findings.length > 0) {
    console.error('Blocked commit because potential secret material was detected:');
    for (const finding of findings) {
        console.error(`  - ${finding}`);
    }
    process.exit(1);
}
