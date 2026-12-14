import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../src/i18n/locales/', import.meta.url).pathname;
const PLURAL = /_(zero|one|two|few|many|other)$/;
const errors = [];
const warnings = [];

const flatten = (obj, prefix = '', out = {}) => {
    for (const [k, v] of Object.entries(obj)) {
        const key = prefix ? `${prefix}.${k}` : k;
        if (v && typeof v === 'object') flatten(v, key, out);
        else out[key] = v;
    }
    return out;
};

const readLocale = (code) => {
    const dir = join(root, code);
    const out = {};
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
        const area = file.slice(0, -5);
        try {
            Object.assign(out, flatten(JSON.parse(readFileSync(join(dir, file), 'utf8')), area));
        } catch (e) {
            errors.push(`${code}/${file}: invalid JSON (${e.message})`);
        }
    }
    return out;
};

const vars = (s) => [...String(s).matchAll(/\{\{\s*([\w.]+)[^}]*\}\}/g)].map((m) => m[1]).sort();
const tags = (s) => [...String(s).matchAll(/<\/?([\w-]+)\s*\/?>/g)].map((m) => m[0].replace(/\s/g, '')).sort();
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const family = (v) => v.replace(/Lower$/, '');
const families = (list) => [...new Set(list.map(family))].sort();
const sameVars = (got, need) =>
    same(families(got), families(need)) && got.every((v) => need.includes(v) || need.some((n) => family(n) === v));

const en = readLocale('en');
const groups = new Map();
for (const key of Object.keys(en)) {
    const base = key.replace(PLURAL, '');
    if (base !== key) groups.set(base, en[`${base}_other`] ?? en[key]);
}
const singles = Object.keys(en).filter((k) => !PLURAL.test(k));
for (const k of Object.keys(en)) if (k.endsWith('._area')) errors.push(`en: leftover placeholder ${k}`);

const only = process.argv.slice(2).find((a) => !a.startsWith('-'));
const locales = readdirSync(root).filter((d) => d !== 'en' && existsSync(join(root, d)) && (!only || d === only));

for (const code of locales) {
    const loc = readLocale(code);
    const categories = new Intl.PluralRules(code).resolvedOptions().pluralCategories;
    const expected = new Set();
    for (const key of singles) {
        expected.add(key);
        const value = loc[key];
        if (value === undefined || value === '') {
            errors.push(`${code}: missing ${key}`);
            continue;
        }
        if (!sameVars(vars(value), vars(en[key]))) errors.push(`${code}: placeholders differ in ${key}: ${vars(en[key])} vs ${vars(value)}`);
        if (!same(tags(value), tags(en[key]))) errors.push(`${code}: markup differs in ${key}`);
        if (String(value) === String(en[key]) && /[a-z]{4,} [a-z]{4,}/i.test(String(en[key]))) warnings.push(`${code}: untranslated? ${key}`);
    }
    for (const [base, source] of groups) {
        const need = vars(source).filter((v) => v !== 'count');
        for (const cat of categories) {
            const key = `${base}_${cat}`;
            expected.add(key);
            const value = loc[key];
            if (value === undefined || value === '') {
                errors.push(`${code}: missing plural ${key}`);
                continue;
            }
            const got = vars(value).filter((v) => v !== 'count');
            if (cat === 'other' ? !sameVars(got, need) : !got.every((v) => need.includes(v) || need.some((n) => family(n) === v))) errors.push(`${code}: placeholders differ in ${key}`);
            if (cat === 'other' && vars(source).includes('count') && !vars(value).includes('count'))
                errors.push(`${code}: ${key} must include {{count}}`);
        }
    }
    for (const key of Object.keys(loc)) if (!expected.has(key)) warnings.push(`${code}: extra key ${key}`);
}

const quiet = process.argv.includes('--quiet');
if (!quiet) for (const w of warnings) console.warn(`warn  ${w}`);
for (const e of errors) console.error(`error ${e}`);
console.log(`${Object.keys(en).length} source strings, ${locales.length} locales, ${errors.length} errors, ${warnings.length} warnings`);
process.exit(errors.length ? 1 : 0);
