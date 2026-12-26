// Turns the two colours of a custom theme into a complete, readable theme.

const HEX = /^#[0-9a-f]{6}$/i;
const MIN_TEXT_CONTRAST = 4.5;

const toChannels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

/** Relative luminance of red, green, and blue from 0 to 255, as WCAG defines it. */
export function getLuminance([red, green, blue]) {
    const [r, g, b] = [red, green, blue].map((value) => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two hex colours, from 1 to 21. */
export function getContrast(first, second) {
    const [low, high] = [first, second].map((hex) => getLuminance(toChannels(hex))).sort((a, b) => a - b);
    return (high + 0.05) / (low + 0.05);
}

const mix = (from, to, share) => {
    const target = toChannels(to);
    return `#${toChannels(from)
        .map((value, index) => Math.round(value + (target[index] - value) * share))
        .map((value) => value.toString(16).padStart(2, '0'))
        .join('')}`;
};

/** Moves a colour towards the text colour until it can be read on the background. */
const makeReadable = (color, background, text) => {
    let share = 0;
    while (share < 1 && getContrast(mix(color, text, share), background) < MIN_TEXT_CONTRAST) share += 0.05;
    return mix(color, text, Math.min(share, 1));
};

export const pickTextColor = (background) =>
    getContrast('#ffffff', background) >= getContrast('#000000', background) ? '#ffffff' : '#000000';

export const DEFAULT_CUSTOM_THEME = { background: '#14121f', accent: '#ffb000' };

/** Reads a saved custom theme. Older versions stored seven colours, of which the background and primary remain. */
export function normalizeCustomTheme(value) {
    const { background, accent, primary } = value && typeof value === 'object' ? value : {};
    const pick = (candidates, fallback) => candidates.find((color) => HEX.test(color)) || fallback;
    return {
        background: pick([background], DEFAULT_CUSTOM_THEME.background),
        accent: pick([accent, primary], DEFAULT_CUSTOM_THEME.accent),
    };
}

/** The variables a theme needs. Text colours are chosen by contrast, and styles/themes.css mixes the rest. */
export function getThemeVariables({ background, accent }) {
    const text = pickTextColor(background);
    // Cards are the page colour with a little text colour mixed in, and small text has to be readable there too
    const card = mix(background, text, 0.06);
    return {
        'color-scheme': text === '#ffffff' ? 'dark' : 'light',
        '--background': background,
        '--foreground': text,
        '--primary': accent,
        '--primary-foreground': pickTextColor(accent),
        '--muted-foreground': makeReadable(mix(text, background, 0.3), card, text),
        '--accent-text': makeReadable(accent, mix(background, accent, 0.12), text),
    };
}

const toCss = (variables) =>
    `:root {\n${Object.entries(variables)
        .map(([name, value]) => `    ${name}: ${value};`)
        .join('\n')}\n}`;

export const buildCustomThemeCss = (colors) => toCss(getThemeVariables(normalizeCustomTheme(colors)));

/**
 * Turns the structured colours of a theme from the store into the variables of this app. Small text keeps the
 * computed shade, because the stored one is often too faint to read.
 */
export function buildStoreThemeCss({ colors = {} } = {}) {
    const names = {
        '--foreground': colors.text,
        '--card': colors.surface,
        '--border': colors.border,
        '--primary-foreground': colors.onAccent,
    };
    const chosen = Object.fromEntries(Object.entries(names).filter(([, color]) => HEX.test(color)));
    return toCss({ ...getThemeVariables(normalizeCustomTheme(colors)), ...chosen });
}
