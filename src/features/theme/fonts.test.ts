import { describe, expect, test } from 'vitest';
import { googleFontFamily, resolveFont } from './fonts';

describe('googleFontFamily', () => {
    test('keeps plain names', () => {
        expect(googleFontFamily('  IBM Plex Mono ')).toBe('IBM Plex Mono');
    });

    test('reads specimen links', () => {
        expect(googleFontFamily('https://fonts.google.com/specimen/Open+Sans?query=open')).toBe('Open Sans');
    });

    test('reads stylesheet links', () => {
        expect(googleFontFamily('https://fonts.googleapis.com/css2?family=Roboto+Slab:wght@400&display=swap')).toBe(
            'Roboto Slab'
        );
    });

    test('strips unsafe characters', () => {
        expect(googleFontFamily("Lato'); }")).toBe('Lato');
    });
});

describe('resolveFont', () => {
    test('presets only change the family', () => {
        expect(resolveFont({ type: 'preset', family: 'Roboto' }, {})).toEqual({
            family: "'Roboto', var(--font-sans)",
            stylesheet: null,
            face: null,
        });
        expect(resolveFont({ type: 'preset', family: 'monospace' }, {}).family).toBe('monospace');
        expect(resolveFont({ type: 'preset', family: 'Apple Music' }, {}).family).toBe(
            "'SF Pro Display', var(--font-sans)"
        );
    });

    test('google fonts load a stylesheet', () => {
        expect(resolveFont({ type: 'google', family: 'Open Sans' }, {}).stylesheet).toBe(
            'https://fonts.googleapis.com/css2?family=Open%20Sans:wght@100;200;300;400;500;600;700;800;900&display=swap'
        );
    });

    test('url fonts declare a font face with the file format', () => {
        const { face } = resolveFont({ type: 'url', family: 'Mine', url: 'https://x.test/a.TTF' }, {});
        expect(face).toContain("font-family: 'Mine'");
        expect(face).toContain("src: url('https://x.test/a.TTF') format('truetype')");
    });

    test('uploaded fonts use the stored data url', () => {
        const font = { name: 'Up', base64: 'data:font/woff2;base64,AA', format: 'woff2', size: 2, uploadedAt: 1 };
        const config = { type: 'uploaded', family: 'Up', fontId: 'uploaded-1' } as const;
        expect(resolveFont(config, { 'uploaded-1': font }).face).toContain(
            "src: url('data:font/woff2;base64,AA') format('woff2')"
        );
        expect(resolveFont(config, {}).face).toBeNull();
    });
});
