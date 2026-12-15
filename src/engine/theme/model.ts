export const THEME_VERSION = 1;
export const SHARE_PREFIX = 'MT1.';
const MAX_CODE = 6000;

export const COLOR_KEYS = [
    'background',
    'surface',
    'surface2',
    'surface3',
    'border',
    'text',
    'muted',
    'accent',
    'onAccent',
    'danger',
] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];

export const SIDEBAR_SIDES = ['left', 'right'] as const;
export const PLAYER_STYLES = ['floating', 'docked', 'minimal'] as const;
export const CARD_SIZES = ['small', 'medium', 'large'] as const;
export const COVER_SHAPES = ['rounded', 'square', 'circle'] as const;
export const TEXT_CASES = ['normal', 'upper', 'lower'] as const;

export interface ThemeSpec {
    v: typeof THEME_VERSION;
    name: string;
    author: string;
    scheme: 'dark' | 'light';
    colors: Record<ColorKey, string>;
    fonts: { body: string; display: string };
    scale: { text: number; radius: number; density: number; weight: number };
    layout: {
        sidebar: (typeof SIDEBAR_SIDES)[number];
        player: (typeof PLAYER_STYLES)[number];
        cards: (typeof CARD_SIZES)[number];
        covers: (typeof COVER_SHAPES)[number];
        headings: (typeof TEXT_CASES)[number];
    };
    effects: { blur: boolean; shadows: boolean; glow: number; borders: boolean };
}

export const RANGES = {
    text: { min: 0.8, max: 1.4, step: 0.05 },
    radius: { min: 0, max: 2.5, step: 0.05 },
    density: { min: 0.7, max: 1.4, step: 0.05 },
    weight: { min: 0.8, max: 1.3, step: 0.05 },
    glow: { min: 0, max: 1, step: 0.05 },
} as const;

export const DEFAULT_THEME: ThemeSpec = {
    v: THEME_VERSION,
    name: 'Custom',
    author: '',
    scheme: 'dark',
    colors: {
        background: '#0a0a0a',
        surface: '#141414',
        surface2: '#1f1f1f',
        surface3: '#2a2a2a',
        border: '#2a2a2a',
        text: '#f5f5f5',
        muted: '#a0a0a0',
        accent: '#f5f5f5',
        onAccent: '#0a0a0a',
        danger: '#f87171',
    },
    fonts: { body: 'Inter', display: '' },
    scale: { text: 1, radius: 1, density: 1, weight: 1 },
    layout: { sidebar: 'left', player: 'floating', cards: 'medium', covers: 'rounded', headings: 'normal' },
    effects: { blur: true, shadows: true, glow: 0, borders: true },
};

const HEX = /^#[0-9a-f]{6}$/;
const SHORT_HEX = /^#[0-9a-f]{3}$/;
const FONT = /^[A-Za-z0-9][A-Za-z0-9 ]{0,47}$/;

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw =>
    value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {};

export const normalizeHex = (value: unknown): string | null => {
    if (typeof value !== 'string') return null;
    const hex = value.trim().toLowerCase();
    if (HEX.test(hex)) return hex;
    if (SHORT_HEX.test(hex)) return `#${[...hex.slice(1)].map((c) => c + c).join('')}`;
    return null;
};

export const cleanFont = (value: unknown): string => {
    if (typeof value !== 'string') return '';
    const name = value.replace(/\s+/g, ' ').trim();
    return FONT.test(name) ? name : '';
};

const text = (value: unknown, max: number, fallback: string): string => {
    if (typeof value !== 'string') return fallback;
    const cleaned = [
        ...[...value]
            .filter((c) => c >= ' ' && c !== '\u007f' && c !== '<' && c !== '>')
            .join('')
            .trim(),
    ]
        .slice(0, max)
        .join('');
    return cleaned || fallback;
};

const number = (value: unknown, range: { min: number; max: number }, fallback: number): number => {
    const n = typeof value === 'number' ? value : Number.NaN;
    if (!Number.isFinite(n)) return fallback;
    return Math.round(Math.min(range.max, Math.max(range.min, n)) * 100) / 100;
};

const pick = <T extends string>(options: readonly T[], value: unknown, fallback: T): T =>
    options.includes(value as T) ? (value as T) : fallback;

const flag = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback);

export const luminance = (hex: string): number => {
    const value = Number.parseInt(hex.slice(1), 16);
    const channel = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel((value >> 16) & 255) + 0.7152 * channel((value >> 8) & 255) + 0.0722 * channel(value & 255);
};

export const contrast = (a: string, b: string): number => {
    const x = luminance(a);
    const y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

export const mix = (a: string, b: string, amount: number): string => {
    const x = Number.parseInt(a.slice(1), 16);
    const y = Number.parseInt(b.slice(1), 16);
    const channel = (shift: number) => Math.round(((x >> shift) & 255) * amount + ((y >> shift) & 255) * (1 - amount));
    return `#${[16, 8, 0].map((shift) => channel(shift).toString(16).padStart(2, '0')).join('')}`;
};

const readable = (fg: string, bg: string): string => {
    if (contrast(fg, bg) >= 3) return fg;
    return luminance(bg) > 0.4 ? '#111111' : '#f5f5f5';
};

export const validateTheme = (input: unknown): ThemeSpec => {
    const raw = record(input);
    const base = DEFAULT_THEME;
    const colorsIn = record(raw.colors);
    const given = (name: ColorKey) => normalizeHex(colorsIn[name]);
    const light = raw.scheme === 'light';
    const background = given('background') ?? (light ? '#f5f5f5' : base.colors.background);
    const ink = readable(given('text') ?? (luminance(background) > 0.4 ? '#111111' : '#f5f5f5'), background);
    const accent = given('accent') ?? ink;
    const derived = (name: ColorKey, amount: number) => given(name) ?? mix(ink, background, amount);
    const colors: Record<ColorKey, string> = {
        background,
        surface: derived('surface', 0.05),
        surface2: derived('surface2', 0.1),
        surface3: derived('surface3', 0.16),
        border: derived('border', 0.14),
        text: ink,
        muted: derived('muted', 0.6),
        accent,
        onAccent: readable(given('onAccent') ?? (luminance(accent) > 0.4 ? '#000000' : '#ffffff'), accent),
        danger: given('danger') ?? base.colors.danger,
    };
    const scheme = pick(['dark', 'light'] as const, raw.scheme, luminance(background) > 0.4 ? 'light' : 'dark');
    const fontsIn = record(raw.fonts);
    const scaleIn = record(raw.scale);
    const layoutIn = record(raw.layout);
    const effectsIn = record(raw.effects);
    return {
        v: THEME_VERSION,
        name: text(raw.name, 40, base.name),
        author: text(raw.author, 40, ''),
        scheme,
        colors,
        fonts: { body: cleanFont(fontsIn.body) || base.fonts.body, display: cleanFont(fontsIn.display) },
        scale: {
            text: number(scaleIn.text, RANGES.text, 1),
            radius: number(scaleIn.radius, RANGES.radius, 1),
            density: number(scaleIn.density, RANGES.density, 1),
            weight: number(scaleIn.weight, RANGES.weight, 1),
        },
        layout: {
            sidebar: pick(SIDEBAR_SIDES, layoutIn.sidebar, base.layout.sidebar),
            player: pick(PLAYER_STYLES, layoutIn.player, base.layout.player),
            cards: pick(CARD_SIZES, layoutIn.cards, base.layout.cards),
            covers: pick(COVER_SHAPES, layoutIn.covers, base.layout.covers),
            headings: pick(TEXT_CASES, layoutIn.headings, base.layout.headings),
        },
        effects: {
            blur: flag(effectsIn.blur, true),
            shadows: flag(effectsIn.shadows, true),
            glow: number(effectsIn.glow, RANGES.glow, 0),
            borders: flag(effectsIn.borders, true),
        },
    };
};

const toBase64Url = (bytes: Uint8Array): string => {
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (value: string): Uint8Array => {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
    return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
};

export const encodeTheme = (theme: ThemeSpec): string =>
    SHARE_PREFIX + toBase64Url(new TextEncoder().encode(JSON.stringify(validateTheme(theme))));

export const decodeTheme = (input: string): ThemeSpec | null => {
    const trimmed = input.trim();
    const code = trimmed.match(/MT1\.[A-Za-z0-9_-]+/)?.[0];
    try {
        if (code && code.length <= MAX_CODE) {
            const json = new TextDecoder().decode(fromBase64Url(code.slice(SHARE_PREFIX.length)));
            return validateTheme(JSON.parse(json));
        }
        if (trimmed.startsWith('{') && trimmed.length <= MAX_CODE) {
            const parsed = record(JSON.parse(trimmed));
            if (parsed.v === THEME_VERSION) return validateTheme(parsed);
        }
    } catch {
        return null;
    }
    return null;
};

export const themeLink = (theme: ThemeSpec, origin = 'https://monochrome.st'): string =>
    `${origin}/settings#theme=${encodeTheme(theme)}`;

export const googleFontStylesheet = (families: string[]): string | null => {
    const names = [...new Set(families.map(cleanFont).filter(Boolean))];
    if (!names.length) return null;
    const query = names
        .map((name) => `family=${encodeURIComponent(name).replace(/%20/g, '+')}:wght@300;400;500;600;700;800`)
        .join('&');
    return `https://fonts.googleapis.com/css2?${query}&display=swap`;
};

export const THEME_PRESETS: ThemeSpec[] = [
    validateTheme({
        name: 'Paper',
        scheme: 'light',
        colors: {
            background: '#f4efe6',
            surface: '#ebe4d8',
            surface2: '#e2d9ca',
            surface3: '#d6ccbb',
            border: '#d6ccbb',
            text: '#2b2620',
            muted: '#6f655a',
            accent: '#b4532a',
            onAccent: '#ffffff',
            danger: '#b42318',
        },
        fonts: { body: 'Source Serif 4', display: 'Fraunces' },
        scale: { radius: 0.4, density: 1.1 },
        layout: { player: 'docked', covers: 'square', headings: 'normal' },
        effects: { blur: false, shadows: false },
    }),
    validateTheme({
        name: 'Neon',
        scheme: 'dark',
        colors: {
            background: '#07060d',
            surface: '#110f1f',
            surface2: '#1a1730',
            surface3: '#252042',
            border: '#2c2650',
            text: '#ece9ff',
            muted: '#9a93c9',
            accent: '#ff2bd6',
            onAccent: '#0b0014',
            danger: '#ff5577',
        },
        fonts: { body: 'Space Grotesk', display: 'Orbitron' },
        scale: { radius: 1.4, weight: 1.1 },
        layout: { cards: 'large', headings: 'upper' },
        effects: { glow: 0.8 },
    }),
    validateTheme({
        name: 'Terminal',
        scheme: 'dark',
        colors: {
            background: '#000000',
            surface: '#050f05',
            surface2: '#0a1a0a',
            surface3: '#123012',
            border: '#1c4a1c',
            text: '#33ff66',
            muted: '#1fa347',
            accent: '#33ff66',
            onAccent: '#000000',
            danger: '#ff4444',
        },
        fonts: { body: 'JetBrains Mono', display: 'VT323' },
        scale: { radius: 0, density: 0.85, text: 0.95 },
        layout: { player: 'minimal', covers: 'square', headings: 'upper', cards: 'small' },
        effects: { blur: false, shadows: false, glow: 0.4 },
    }),
    validateTheme({
        name: 'Soft',
        scheme: 'light',
        colors: {
            background: '#fbf7ff',
            surface: '#f3ecfb',
            surface2: '#ebe1f7',
            surface3: '#dfd2f0',
            border: '#e3d8f2',
            text: '#2d2540',
            muted: '#776b8f',
            accent: '#7c5cff',
            onAccent: '#ffffff',
            danger: '#e5484d',
        },
        fonts: { body: 'Nunito', display: 'Quicksand' },
        scale: { radius: 2, density: 1.15 },
        layout: { covers: 'circle', cards: 'large' },
    }),
];
