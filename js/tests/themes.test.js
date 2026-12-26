import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { applyLook, LOOKS, themeManager } from '../storage.js';
import { buildStoreThemeCss, getContrast, getThemeVariables, normalizeCustomTheme } from '../storage/themeColors.js';
import { createLensMap } from '../liquidGlass.js';
import '../../styles/tokens.css';
import '../../styles/themes.css';
import '../../styles/looks.css';

const root = document.documentElement;
const THEMES = [
    'monochrome',
    'white',
    'spotify',
    'apple-music',
    'youtube-music',
    'tidal',
    'amazon-music',
    'deezer',
    'soundcloud',
    'dark',
    'ocean',
    'purple',
    'forest',
    'mocha',
    'machiatto',
    'frappe',
    'latte',
];

/** Paints CSS colours over each other, so mixed and see-through tokens become plain hex colours. */
function paint(...tokens) {
    const context = new OffscreenCanvas(1, 1).getContext('2d');
    for (const token of tokens) {
        const probe = document.createElement('i');
        probe.style.color = `var(${token})`;
        document.body.append(probe);
        context.fillStyle = getComputedStyle(probe).color;
        probe.remove();
        context.fillRect(0, 0, 1, 1);
    }
    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
    return `#${[red, green, blue].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

function expectReadable() {
    /** @type {Array<[string, string[]]>} */
    const pairs = [
        ['--foreground', ['--background']],
        ['--muted-foreground', ['--background']],
        ['--muted-foreground', ['--background', '--card']],
        ['--accent-text', ['--background']],
        ['--primary-foreground', ['--primary']],
        ['--inverse-text', ['--inverse-surface']],
        ['--inverse-row-text', ['--inverse-row-surface']],
    ];
    for (const [text, surface] of pairs) {
        const contrast = getContrast(paint(...surface, text), paint(...surface));
        expect(contrast, `${text} on ${surface.at(-1)}`).toBeGreaterThanOrEqual(4.5);
    }
}

describe('themes', () => {
    beforeAll(() => localStorage.clear());
    afterEach(() => {
        applyLook('system');
        localStorage.clear();
        root.className = '';
    });

    test.each(THEMES)('%s keeps every text readable', (theme) => {
        themeManager.setTheme(theme);
        expectReadable();
    });

    test.each([
        ['#ffffff', '#ffff00'],
        ['#000000', '#00008b'],
        ['#808080', '#7a7a7a'],
        ['#14121f', '#ffb000'],
        ['#fdf6e3', '#268bd2'],
    ])('a custom theme from %s and %s keeps every text readable', (background, accent) => {
        themeManager.setCustomTheme({ background, accent });
        expect(paint('--background')).toBe(background);
        expect(paint('--primary')).toBe(accent);
        expectReadable();
    });

    test('a palette from an older version keeps its background and main colour', () => {
        expect(normalizeCustomTheme({ background: '#101010', primary: '#ff0000', muted: '#222222' })).toEqual({
            background: '#101010',
            accent: '#ff0000',
        });
        expect(getThemeVariables(normalizeCustomTheme('broken'))['--background']).toMatch(/^#[0-9a-f]{6}$/);
    });

    test('a structured theme from the store becomes variables and ignores anything that is not a colour', () => {
        const css = buildStoreThemeCss({
            colors: { background: '#302d24', text: '#f5e7c8', accent: '#e5a34f', surface: 'red;} body{display:none' },
        });
        expect(css).toContain('--background: #302d24;');
        expect(css).toContain('--foreground: #f5e7c8;');
        expect(css).toContain('--primary: #e5a34f;');
        expect(css).not.toContain('display:none');
    });

    test('light backgrounds switch the page to light mode', () => {
        themeManager.setCustomTheme({ background: '#fafafa', accent: '#3366ff' });
        expect(root.dataset.mode).toBe('light');
        themeManager.setTheme('spotify');
        expect(root.dataset.mode).toBe('dark');
    });
});

describe('looks', () => {
    test.each(Object.keys(LOOKS))('%s sets colours, corners, artwork, and glass together', (look) => {
        applyLook(look);
        expect(themeManager.getTheme()).toBe(look);
        expect(root.classList.contains('rounded-corners')).toBe(LOOKS[look].isRounded);
        expect(root.classList.contains('liquid-glass')).toBe(LOOKS[look].isGlass);
        expect(root.classList.contains('mono-artwork')).toBe(LOOKS[look].hasMonoArtwork);
    });

    test('Rounded Corners changes the shape tokens and a theme can still override them', () => {
        const radius = () => getComputedStyle(root).getPropertyValue('--radius-lg').trim();
        applyLook('system');
        expect(radius()).toBe('0');
        applyLook('spotify');
        expect(radius()).toBe('16px');
        const theme = document.createElement('style');
        theme.textContent = ':root { --radius-lg: 3px }';
        document.head.append(theme);
        expect(radius()).toBe('3px');
        theme.remove();
    });

    test('the lens pulls inwards at the edges and leaves the middle alone', () => {
        const { data, width } = createLensMap(200, 100, 16);
        const at = (x, y) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 2)];
        expect(at(100, 50)).toEqual([128, 128]);
        expect(at(0, 50)[0]).toBeGreaterThan(200);
        expect(at(199, 50)[0]).toBeLessThan(56);
        expect(at(100, 0)[1]).toBeGreaterThan(200);
        expect(at(100, 99)[1]).toBeLessThan(56);
    });
});
