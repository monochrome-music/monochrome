import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ListeningPartyManager } from '../listening-party.js';
import {
    parseRelaxedContainerLiteral,
    sanitizeCssDeclarationValue,
    sanitizeFontFamily,
    sanitizeFontStylesheetUrl,
    sanitizeHttpUrl,
    sanitizeThemeCss,
} from '../security.js';
import { decodeHtml } from '../text.js';
import { createPlaceholder } from '../trackMarkup.js';

describe('Security hardening helpers', () => {
    it('parses relaxed Python container literals without executing code', () => {
        const parsed = parseRelaxedContainerLiteral(
            "{'id': 'p1', 'active': True, 'deleted': False, 'extra': None, 'items': [1, 2]}"
        );
        expect(parsed).toEqual({
            id: 'p1',
            active: true,
            deleted: false,
            extra: null,
            items: [1, 2],
        });
    });

    it('rejects arbitrary JS expressions and prototype pollution keys', () => {
        expect(parseRelaxedContainerLiteral('[(function(){ window.__pwned = true })()]')).toBeUndefined();
        expect(parseRelaxedContainerLiteral("{'a': alert(1)}")).toBeUndefined();
        const protoObj = parseRelaxedContainerLiteral("{'__proto__': {'polluted': true}, 'safe': 'ok'}");
        expect(protoObj).toEqual({ safe: 'ok' });
        expect({}.polluted).toBeUndefined();
    });

    it('sanitizes URLs to allow only safe http(s) schemes', () => {
        expect(sanitizeHttpUrl('javascript:alert(1)')).toBe('');
        expect(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe('');
        expect(sanitizeHttpUrl('https://monochrome.tf/album/123')).toBe('https://monochrome.tf/album/123');
        expect(sanitizeHttpUrl('http://example.com', { requireHttps: true })).toBe('');
    });

    it('strips dangerous CSS constructs from community themes', () => {
        const dirtyCss = [
            '@import url("https://evil.example/steal.css");',
            ':root { --background: #111; background-image: url("https://evil.example/ping"); --x: expression(alert(1)); }',
            '</style><script>alert(1)</script>',
        ].join('\n');

        const cleaned = sanitizeThemeCss(dirtyCss);
        expect(cleaned).not.toContain('@import');
        expect(cleaned).not.toContain('</style');
        expect(cleaned).not.toContain('evil.example');
        expect(cleaned).not.toContain('expression(');
        expect(cleaned).toContain('--background: #111');
    });

    it.each([
        ['an escaped function name', '.a { background: u\\72l(https://evil.example/ping) }'],
        ['an escaped name in letters only', '.a { background: u\\rl(https://evil.example/ping) }'],
        ['an escaped import', '@\\69mport "https://evil.example/a.css";'],
        ['an import rebuilt by the removal of another', '@imp@import x;ort "https://evil.example/a.css";'],
        ['a bracket inside a quoted address', '.a { background: url("https://evil.example/a)b") }'],
        ['an address that is never closed', '.a { background: url("https://evil.example/ping'],
        ['an image set of plain strings', '.a { background: image-set("https://evil.example/ping" 1x) }'],
    ])('keeps themes from loading outside files through %s', (_name, css) => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(sanitizeThemeCss(css));
        const rules = [...sheet.cssRules].map((rule) => rule.cssText).join('');
        expect(rules).not.toContain('evil.example');
        expect(sanitizeThemeCss(css)).not.toMatch(/@import|url\s*\(\s*["']?https:\/\/evil/i);
    });

    it('leaves a harmless theme as it was written', () => {
        const css =
            ':root { --background: #111; }\n.a::before { content: "\\201C"; background: url("/assets/a.png"); }';
        expect(sanitizeThemeCss(css)).toBe(css);
    });

    it('takes stylesheets from known hosts only, and font files from any HTTPS host', () => {
        expect(sanitizeFontStylesheetUrl('https://evil.example/restyle.css')).toBe('');
        expect(sanitizeFontStylesheetUrl('https://fonts.example/a.woff2')).toBe('https://fonts.example/a.woff2');
    });

    it('validates theme preview values and custom font inputs', () => {
        expect(sanitizeCssDeclarationValue('#121212')).toBe('#121212');
        expect(sanitizeCssDeclarationValue('#111; background: url(https://evil.example)')).toBe('');
        expect(sanitizeCssDeclarationValue('red" onclick="alert(1)')).toBe('');
        expect(sanitizeFontFamily('Inter, sans-serif')).toBe('Inter');
        expect(sanitizeFontFamily('Inter; } body { display:none }')).toBe('');
        expect(sanitizeFontStylesheetUrl('http://evil.example/font.css')).toBe('');
        expect(sanitizeFontStylesheetUrl('https://fonts.googleapis.com/css2?family=Inter')).toBe(
            'https://fonts.googleapis.com/css2?family=Inter'
        );
    });

    it('decodes HTML entities without executing element event handlers', () => {
        window.__decodedXssTriggered = false;
        const decoded = decodeHtml('Rock &amp; Roll <img src=x onerror="window.__decodedXssTriggered=true">');
        expect(decoded).toContain('Rock & Roll');
        expect(window.__decodedXssTriggered).toBe(false);
        delete window.__decodedXssTriggered;
    });

    it('escapes placeholder error text before wrapping in markup', () => {
        const html = createPlaceholder('<img src=x onerror="alert(1)">');
        const container = document.createElement('div');
        container.innerHTML = html;
        expect(container.querySelector('img')).toBeNull();
        expect(container.textContent).toContain('<img src=x onerror="alert(1)">');
    });
});

describe('Listening party chat XSS prevention', () => {
    let container;

    beforeEach(() => {
        container = document.createElement('div');
        container.id = 'party-chat-messages';
        document.body.appendChild(container);
    });

    afterEach(() => {
        container.remove();
    });

    it('renders messages without script tags, inline handlers, SVG active embeds, or Tenor scripts', () => {
        const managerStub = {
            memberId: 'm-self',
            members: [{ id: 'm-other', name: 'Guest' }],
        };

        ListeningPartyManager.prototype.addChatMessage.call(managerStub, {
            member_id: 'm-other',
            sender_name: '<script>window.__nameXss=1</script>Attacker',
            content:
                '<img src=x onerror=alert(1)> https://example.com/vector.svg https://tenor.com/view/dance-12345 https://cdn.example.com/pic.png',
        });

        expect(container.querySelectorAll('script')).toHaveLength(0);
        expect(container.querySelector('.tenor-embed')).toBeNull();

        const senderEl = container.querySelector('.chat-msg-name');
        expect(senderEl.textContent).toBe('<script>window.__nameXss=1</script>Attacker');

        const imgs = Array.from(container.querySelectorAll('img'));
        expect(imgs).toHaveLength(1);
        expect(imgs[0].getAttribute('src')).toBe('https://cdn.example.com/pic.png');
        expect(imgs[0].getAttribute('onclick')).toBeNull();

        const links = Array.from(container.querySelectorAll('a[href]'));
        expect(links.length).toBeGreaterThan(0);
        for (const link of links) {
            expect(link.getAttribute('rel')).toBe('noopener noreferrer');
        }
    });
});
