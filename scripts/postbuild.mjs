/**
 * Purpose: Cross-platform post-build hook copying browser extension assets into the distribution output directory.
 * Inputs: extensions/ directory at repository root.
 * Outputs: dist/Monochrome/extensions/ populated cleanly after build.
 * Run: node scripts/postbuild.mjs
 */

import fs from 'node:fs';
import path from 'node:path';

const src = path.resolve('extensions');
const dest = path.resolve('dist', 'Monochrome', 'extensions');

if (fs.existsSync(src)) {
    fs.mkdirSync(dest, { recursive: true });
    fs.cpSync(src, dest, { recursive: true });
    console.log(`Extensions copied to ${dest}`);
}
