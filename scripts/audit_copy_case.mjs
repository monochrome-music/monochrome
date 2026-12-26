/**
 * Purpose: List user-facing strings in js/, index.html, and the static public pages that are not in Title Case.
 * Inputs: Source files. Strings on console, throw, and test lines are skipped, so most remaining hits are log text.
 * Outputs: One line per hit with its file, line, and text. Always exits 0, because log text needs a human decision.
 * Run: node scripts/audit_copy_case.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
const small = new Set('a an the and but or nor for from of on in to at by as per via vs with'.split(' '));
const isBad = (text) => {
    const t = text.replace(/&[a-z#0-9]+;/gi, ' ').trim();
    if (!/^[A-Z“]/.test(t) || !/\s/.test(t) || /https?:|[{}<>=;]|^\w+Error/.test(t)) return false;
    const words = t.split(/\s+/);
    return words
        .slice(1)
        .some((w) => /^[“(‘'"]?[a-z][a-z’']+[.,:!?…)”]*$/.test(w) && !small.has(w.replace(/[^a-z]/g, '')));
};
const skip = /console\.|new Error|throw |logger|\.warn\(|reject\(|it\(|describe\(/;
const walk = (d) =>
    fs
        .readdirSync(d, { withFileTypes: true })
        .flatMap((e) =>
            e.isDirectory()
                ? e.name === 'tests'
                    ? []
                    : walk(path.join(d, e.name))
                : /\.(js|ts)$/.test(e.name) && !/\.d\.ts$/.test(e.name)
                  ? [path.join(d, e.name)]
                  : []
        );
for (const file of walk('js')) {
    const text = fs.readFileSync(file, 'utf8');
    const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const visit = (n) => {
        if (
            ts.isStringLiteralLike(n) ||
            n.kind === ts.SyntaxKind.TemplateHead ||
            n.kind === ts.SyntaxKind.TemplateMiddle ||
            n.kind === ts.SyntaxKind.TemplateTail
        ) {
            const { line } = src.getLineAndCharacterOfPosition(n.getStart());
            const lineText = text.split('\n')[line] + (text.split('\n')[line - 1] ?? '');
            const parts = n.text.includes('<') ? n.text.split(/<[^>]*>/) : [n.text];
            for (const p of parts)
                if (isBad(p) && !skip.test(lineText))
                    console.log(`${file}:${line + 1}: ${p.trim().replace(/\s+/g, ' ').slice(0, 140)}`);
        }
        ts.forEachChild(n, visit);
    };
    visit(src);
}
for (const file of ['index.html', 'public/discord.html', 'public/challenge.html']) {
    if (!fs.existsSync(file)) continue;
    const html = fs
        .readFileSync(file, 'utf8')
        .replace(/<(script|style)[\s\S]*?<\/\1>/g, '')
        .replace(/<!--[\s\S]*?-->/g, '');
    for (const p of html.split(/<[^>]*>/))
        if (isBad(p)) console.log(`${file}: ${p.trim().replace(/\s+/g, ' ').slice(0, 140)}`);
    for (const m of html.matchAll(/(?:aria-label|placeholder|data-tooltip|alt|title)="([^"]+)"/g))
        if (isBad(m[1])) console.log(`${file} attr: ${m[1]}`);
}
