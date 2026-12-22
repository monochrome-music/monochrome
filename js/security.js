// js/security.js

const ALLOWED_CSS_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com']);
const SAFE_FONT_FAMILY_RE = /^[a-zA-Z0-9\s,'"_.-]{1,120}$/;

/**
 * Validates that a URL uses an explicit http: or https: scheme.
 *
 * @param {unknown} rawUrl
 * @param {{ requireHttps?: boolean }} [options]
 * @returns {string} Validated href or empty string when rejected.
 */
export function sanitizeHttpUrl(rawUrl, { requireHttps = false } = {}) {
    if (typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    try {
        const parsed = new URL(trimmed);
        if (requireHttps) {
            return parsed.protocol === 'https:' ? parsed.href : '';
        }
        return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
    } catch {
        return '';
    }
}

/**
 * Validates a CSS custom-property font family string against an explicit character allowlist.
 *
 * @param {unknown} rawFont
 * @returns {string}
 */
export function sanitizeFontFamily(rawFont) {
    if (typeof rawFont !== 'string') return '';
    const primary = rawFont.split(',')[0].trim().replace(/['"]/g, '');
    return SAFE_FONT_FAMILY_RE.test(primary) ? primary : '';
}

/**
 * Validates an HTTPS URL for external font loading (Google Fonts or explicit font files).
 *
 * @param {unknown} rawUrl
 * @returns {string}
 */
export function sanitizeFontStylesheetUrl(rawUrl) {
    const safeUrl = sanitizeHttpUrl(rawUrl, { requireHttps: true });
    if (!safeUrl) return '';
    try {
        const parsed = new URL(safeUrl);
        // A stylesheet can restyle the whole app, so it must come from a known host. A font file cannot
        if (ALLOWED_CSS_HOSTS.has(parsed.hostname) || /\.(?:woff2?|ttf|otf)$/i.test(parsed.pathname)) {
            return parsed.href;
        }
        return '';
    } catch {
        return '';
    }
}

/**
 * Validates a single CSS variable declaration value (no brace breakout, semicolons, or url()/expression()).
 *
 * @param {unknown} value
 * @returns {string}
 */
export function sanitizeCssDeclarationValue(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 200) return '';
    if (/[{};<>"\\`\r\n]|\/\*/.test(trimmed)) return '';
    if (/(?:url\s*\(|expression\s*\(|javascript:|data:|-moz-binding|behavior\s*:)/i.test(trimmed)) {
        return '';
    }
    return trimmed;
}

/**
 * Strips dangerous directives from community-supplied CSS before inserting into a style element.
 *
 * @param {unknown} css
 * @returns {string}
 */
export function sanitizeThemeCss(css) {
    if (typeof css !== 'string') return '';
    let clean = decodeCssLetterEscapes(css);
    // Removing one directive can join the text around it into another, so repeat until nothing changes
    for (let previous = null; previous !== clean;) {
        previous = clean;
        clean = stripUnsafeCss(clean);
    }
    return clean;
}

/** Rewrites escaped letters, so that `u\72l(` is seen as the `url(` that browsers read. */
function decodeCssLetterEscapes(css) {
    return css
        .replace(/\\([0-9a-f]{1,6})(?:\r\n|[ \t\r\n\f])?/gi, (escape, hex) => {
            const char = String.fromCodePoint(Math.min(Number.parseInt(hex, 16), 0x10ffff));
            return /[a-z-]/i.test(char) && char.length === 1 && char < '\x7f' ? char : escape;
        })
        .replace(/\\([g-z])/gi, '$1');
}

function stripUnsafeCss(css) {
    return (
        css
            .replace(/<\/style/gi, '')
            .replace(/@import\b[^;]*(;|$)/gi, '')
            .replace(/@charset\b[^;]*(;|$)/gi, '')
            .replace(/expression\s*\([^)]*\)/gi, 'none')
            .replace(/-moz-binding\s*:[^;]*(;|$)/gi, '')
            .replace(/behavior\s*:[^;]*(;|$)/gi, '')
            // These take an address as a plain string, without url()
            .replace(/(?:(?:-webkit-)?image-set|\bimage|\bsrc)\s*\(/gi, 'blocked(')
            .replace(/url\s*\(\s*(?:"([^"]*)"|'([^']*)'|([^)"']*))\s*\)/gi, (_full, double, single, bare) => {
                const candidate = (double ?? single ?? bare).trim().replace(/["\\\r\n]/g, '');
                if (candidate.startsWith('/assets/')) {
                    return `url("${candidate}")`;
                }
                const safeHttps = sanitizeHttpUrl(candidate, { requireHttps: true });
                if (safeHttps) {
                    try {
                        const parsed = new URL(safeHttps);
                        if (ALLOWED_CSS_HOSTS.has(parsed.hostname)) {
                            return `url("${parsed.href}")`;
                        }
                    } catch {
                        return 'none';
                    }
                }
                return 'none';
            })
            // Whatever did not parse above, such as an address without its closing bracket
            .replace(/url\s*\((?!"(?:\/assets\/|https:\/\/fonts\.(?:googleapis|gstatic)\.com\/)[^"]*"\))/gi, 'blocked(')
    );
}

/**
 * Parses a relaxed JSON or Python-style repr literal ({...} or [...]) without code evaluation.
 * Supports single-quoted strings, Python booleans/None, trailing commas, and standard escapes.
 *
 * @param {string} rawText
 * @returns {unknown} Parsed value or undefined if input is not a valid literal.
 */
export function parseRelaxedContainerLiteral(rawText) {
    if (typeof rawText !== 'string') {
        return undefined;
    }
    const text = rawText.trim();
    if (!text.startsWith('{') && !text.startsWith('[')) {
        return undefined;
    }

    let pos = 0;

    function skipWhitespace() {
        while (pos < text.length && /\s/.test(text[pos])) pos += 1;
    }

    function parseString(quoteChar) {
        pos += 1;
        let result = '';
        while (pos < text.length) {
            const ch = text[pos];
            if (ch === quoteChar) {
                pos += 1;
                return result;
            }
            if (ch === '\\') {
                pos += 1;
                if (pos >= text.length) throw new SyntaxError('Unterminated escape');
                const esc = text[pos];
                pos += 1;
                if (esc === 'n') result += '\n';
                else if (esc === 'r') result += '\r';
                else if (esc === 't') result += '\t';
                else if (esc === 'b') result += '\b';
                else if (esc === 'f') result += '\f';
                else if (esc === 'u') {
                    const hex = text.slice(pos, pos + 4);
                    if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new SyntaxError('Invalid unicode escape');
                    result += String.fromCharCode(Number.parseInt(hex, 16));
                    pos += 4;
                } else if (esc === 'x') {
                    const hex = text.slice(pos, pos + 2);
                    if (!/^[0-9a-fA-F]{2}$/.test(hex)) throw new SyntaxError('Invalid hex escape');
                    result += String.fromCharCode(Number.parseInt(hex, 16));
                    pos += 2;
                } else {
                    result += esc;
                }
                continue;
            }
            result += ch;
            pos += 1;
        }
        throw new SyntaxError('Unterminated string literal');
    }

    function parseKeywordOrNumber() {
        const rest = text.slice(pos);
        const kwMatch = rest.match(/^(True|true|False|false|None|null)\b/);
        if (kwMatch) {
            const word = kwMatch[1];
            pos += word.length;
            if (word === 'True' || word === 'true') return true;
            if (word === 'False' || word === 'false') return false;
            return null;
        }
        const numMatch = rest.match(/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/);
        if (numMatch) {
            pos += numMatch[0].length;
            const num = Number(numMatch[0]);
            if (!Number.isFinite(num)) throw new SyntaxError('Non-finite number');
            return num;
        }
        throw new SyntaxError(`Unexpected token near index ${pos}`);
    }

    function parseArray() {
        pos += 1;
        const arr = [];
        skipWhitespace();
        if (text[pos] === ']') {
            pos += 1;
            return arr;
        }
        while (pos < text.length) {
            arr.push(parseValue());
            skipWhitespace();
            if (text[pos] === ',') {
                pos += 1;
                skipWhitespace();
                if (text[pos] === ']') {
                    pos += 1;
                    return arr;
                }
                continue;
            }
            if (text[pos] === ']') {
                pos += 1;
                return arr;
            }
            throw new SyntaxError(`Expected ',' or ']' at index ${pos}`);
        }
        throw new SyntaxError('Unterminated array literal');
    }

    function parseObject() {
        pos += 1;
        const obj = {};
        skipWhitespace();
        if (text[pos] === '}') {
            pos += 1;
            return obj;
        }
        while (pos < text.length) {
            skipWhitespace();
            const ch = text[pos];
            if (ch !== '"' && ch !== "'") {
                throw new SyntaxError(`Expected quoted key at index ${pos}`);
            }
            const key = parseString(ch);
            skipWhitespace();
            if (text[pos] !== ':') {
                throw new SyntaxError(`Expected ':' at index ${pos}`);
            }
            pos += 1;
            const val = parseValue();
            if (key !== '__proto__' && key !== 'constructor' && key !== 'prototype') {
                Object.defineProperty(obj, key, {
                    value: val,
                    enumerable: true,
                    writable: true,
                    configurable: true,
                });
            }
            skipWhitespace();
            if (text[pos] === ',') {
                pos += 1;
                skipWhitespace();
                if (text[pos] === '}') {
                    pos += 1;
                    return obj;
                }
                continue;
            }
            if (text[pos] === '}') {
                pos += 1;
                return obj;
            }
            throw new SyntaxError(`Expected ',' or '}' at index ${pos}`);
        }
        throw new SyntaxError('Unterminated object literal');
    }

    function parseValue() {
        skipWhitespace();
        const ch = text[pos];
        if (ch === '{') return parseObject();
        if (ch === '[') return parseArray();
        if (ch === '"' || ch === "'") return parseString(ch);
        return parseKeywordOrNumber();
    }

    try {
        const parsed = parseValue();
        skipWhitespace();
        if (pos !== text.length) {
            return undefined;
        }
        return parsed;
    } catch {
        return undefined;
    }
}
