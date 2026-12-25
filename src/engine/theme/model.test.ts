import { describe, expect, it } from 'vitest';
import {
    DEFAULT_THEME,
    THEME_PRESETS,
    contrast,
    decodeTheme,
    encodeTheme,
    googleFontStylesheet,
    validateTheme,
} from './model';

describe('theme model', () => {
    it('round-trips through a share code', () => {
        for (const preset of THEME_PRESETS) expect(decodeTheme(encodeTheme(preset))).toEqual(preset);
    });

    it('drops anything that is not a whitelisted value', () => {
        const theme = validateTheme({
            name: '<script>alert(1)</script>',
            colors: { background: 'url(javascript:alert(1))', accent: 'red; --x: 1', text: '#FFF' },
            fonts: { body: "Inter'); @import url(evil", display: 'Roboto Slab' },
            scale: { text: 99, radius: -4, density: 'x' },
            layout: { sidebar: 'top', player: 'docked' },
            effects: { blur: 'no', glow: 5 },
            css: 'body{display:none}',
            extra: { nested: true },
        });
        expect(theme.name).toBe('scriptalert(1)/script');
        expect(theme.colors.background).toBe(DEFAULT_THEME.colors.background);
        expect(theme.colors.accent).toBe(theme.colors.text);
        expect(theme.colors.text).toBe('#ffffff');
        expect(theme.fonts).toEqual({ body: 'Inter', display: 'Roboto Slab' });
        expect(theme.scale).toEqual({ text: 1.4, radius: 0, density: 1, weight: 1 });
        expect(theme.layout.sidebar).toBe('left');
        expect(theme.layout.player).toBe('docked');
        expect(theme.effects).toEqual({ blur: true, glass: true, shadows: true, glow: 1, borders: true });
        expect(Object.keys(theme)).not.toContain('css');
    });

    it('lets a theme set Liquid Glass and follows blur when it does not', () => {
        const glass = (effects: object) => validateTheme({ effects }).effects.glass;
        expect(glass({})).toBe(true);
        expect(glass({ blur: false })).toBe(false);
        expect(glass({ blur: false, glass: true })).toBe(true);
        expect(glass({ blur: true, glass: false })).toBe(false);
    });

    it('keeps text readable against the background', () => {
        const theme = validateTheme({
            colors: { background: '#ffffff', text: '#fefefe', accent: '#000000', onAccent: '#010101' },
        });
        expect(contrast(theme.colors.text, theme.colors.background)).toBeGreaterThanOrEqual(3);
        expect(contrast(theme.colors.onAccent, theme.colors.accent)).toBeGreaterThanOrEqual(3);
    });

    it('rejects garbage codes', () => {
        expect(decodeTheme('MT1.!!!')).toBeNull();
        expect(decodeTheme('hello')).toBeNull();
        expect(decodeTheme(`MT1.${'A'.repeat(7000)}`)).toBeNull();
        expect(decodeTheme(`https://monochrome.st/settings#theme=${encodeTheme(DEFAULT_THEME)}`)).toEqual(
            DEFAULT_THEME
        );
    });

    it('only builds Google Fonts URLs', () => {
        expect(googleFontStylesheet(['Space Grotesk', 'x"/><b'])).toBe(
            'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600;700;800&display=swap'
        );
        expect(googleFontStylesheet([''])).toBeNull();
    });
});
