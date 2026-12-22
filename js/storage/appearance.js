import { readBoolStorage, writeBoolStorage, createToggleSetting } from './storageAccess.js';
import { buildCustomThemeCss, getLuminance, normalizeCustomTheme } from './themeColors.js';

const CUSTOM_STYLE_ID = 'custom-theme-style';

/** Writes the CSS of a custom or community theme, or removes it. */
export function setThemeStyle(css) {
    let style = document.getElementById(CUSTOM_STYLE_ID);
    if (!css) {
        style?.remove();
        return;
    }
    if (!style) {
        style = document.createElement('style');
        style.id = CUSTOM_STYLE_ID;
        document.head.appendChild(style);
    }
    style.textContent = css;
}

/**
 * The colour theme: a block of styles/themes.css, `system`, `custom` (two colours), or `community` (CSS from the
 * theme store). The boot script in index.html applies the same choice before the first paint.
 */
export const themeManager = {
    STORAGE_KEY: 'monochrome-theme',
    CUSTOM_THEME_KEY: 'monochrome-custom-theme',
    CUSTOM_CSS_KEY: 'monochrome-custom-theme-css',
    COMMUNITY_CSS_KEY: 'custom_theme_css',

    getTheme() {
        try {
            const theme = localStorage.getItem(this.STORAGE_KEY) || 'system';
            // Older versions stored community themes as custom themes
            return theme === 'custom' && localStorage.getItem(this.COMMUNITY_CSS_KEY) ? 'community' : theme;
        } catch {
            return 'system';
        }
    },

    setTheme(theme) {
        localStorage.setItem(this.STORAGE_KEY, theme);
        if (theme !== 'community') {
            localStorage.removeItem(this.COMMUNITY_CSS_KEY);
            localStorage.removeItem('community-theme');
        }
        this.applyTheme();
    },

    applyTheme() {
        const theme = this.getTheme();
        const isSystemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        const resolved = theme === 'system' ? (isSystemDark ? 'monochrome' : 'white') : theme;
        document.documentElement.setAttribute('data-theme', resolved);

        if (theme === 'custom') {
            const css = buildCustomThemeCss(this.getCustomTheme());
            localStorage.setItem(this.CUSTOM_CSS_KEY, css);
            setThemeStyle(css);
        } else if (theme !== 'community') {
            setThemeStyle('');
        }
        this.announceTheme();
    },

    /** Marks the theme as light or dark by its real page colour, which also covers community themes. */
    announceTheme() {
        const color = getComputedStyle(document.body).backgroundColor;
        const channels = color
            .match(/^rgb\((\d+), (\d+), (\d+)\)$/)
            ?.slice(1)
            .map(Number);
        const isLight = Boolean(channels) && getLuminance(channels) > 0.4;
        document.documentElement.setAttribute('data-mode', isLight ? 'light' : 'dark');
        if (channels) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
        window.dispatchEvent(new CustomEvent('theme-changed', { detail: { theme: this.getTheme() } }));
    },

    getCustomTheme() {
        try {
            return normalizeCustomTheme(JSON.parse(localStorage.getItem(this.CUSTOM_THEME_KEY)));
        } catch {
            return normalizeCustomTheme(null);
        }
    },

    setCustomTheme(colors) {
        localStorage.setItem(this.CUSTOM_THEME_KEY, JSON.stringify(normalizeCustomTheme(colors)));
        this.setTheme('custom');
    },
};

export const disableBlurEffectsSettings = {
    STORAGE_KEY: 'disable-blur-effects',
    ROOT_CLASS: 'disable-blur-effects',

    isEnabled() {
        return readBoolStorage(this.STORAGE_KEY, false);
    },

    apply() {
        const enabled = this.isEnabled();
        const root = typeof document === 'undefined' ? null : document.documentElement;
        root?.classList.toggle(this.ROOT_CLASS, enabled);

        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('disable-blur-effects-changed', { detail: { enabled } }));
        }
    },

    setEnabled(enabled) {
        writeBoolStorage(this.STORAGE_KEY, enabled);
        this.apply();
    },
};

export const dynamicColorSettings = createToggleSetting('dynamic-color-enabled', false);

/** A switch that is a class on the root element, so styles can follow it. */
const createLookSetting = (storageKey, className, defaultValue) => ({
    ...createToggleSetting(storageKey, defaultValue),

    apply() {
        document.documentElement.classList.toggle(className, this.isEnabled());
        window.dispatchEvent(new CustomEvent('look-changed'));
    },
});

/** Prints artwork in black and white until it is hovered, focused, or playing. */
export const monoArtworkSettings = createLookSetting('monochrome-artwork-enabled', 'mono-artwork', true);
export const roundedCornersSettings = createLookSetting('rounded-corners-enabled', 'rounded-corners', false);
export const liquidGlassSettings = createLookSetting('liquid-glass-enabled', 'liquid-glass', false);

/** Complete looks: one choice sets the colours, the corners, the artwork, and the glass. */
export const LOOKS = {
    system: { hasMonoArtwork: true, isRounded: false, isGlass: false },
    spotify: { hasMonoArtwork: false, isRounded: true, isGlass: false },
    'apple-music': { hasMonoArtwork: false, isRounded: true, isGlass: true },
    'youtube-music': { hasMonoArtwork: false, isRounded: true, isGlass: false },
    tidal: { hasMonoArtwork: false, isRounded: false, isGlass: false },
    'amazon-music': { hasMonoArtwork: false, isRounded: true, isGlass: false },
    deezer: { hasMonoArtwork: false, isRounded: true, isGlass: false },
    soundcloud: { hasMonoArtwork: false, isRounded: true, isGlass: false },
};

export function applyLook(theme) {
    const { hasMonoArtwork, isRounded, isGlass } = LOOKS[theme];
    monoArtworkSettings.setEnabled(hasMonoArtwork);
    roundedCornersSettings.setEnabled(isRounded);
    liquidGlassSettings.setEnabled(isGlass);
    [monoArtworkSettings, roundedCornersSettings, liquidGlassSettings].forEach((setting) => setting.apply());
    themeManager.setTheme(theme);
}

export const cardSettings = {
    COMPACT_ARTIST_KEY: 'card-compact-artist',
    COMPACT_ALBUM_KEY: 'card-compact-album',

    isCompactArtist() {
        try {
            return localStorage.getItem(this.COMPACT_ARTIST_KEY) === 'true';
        } catch {
            return false;
        }
    },

    setCompactArtist(enabled) {
        localStorage.setItem(this.COMPACT_ARTIST_KEY, enabled ? 'true' : 'false');
    },

    isCompactAlbum() {
        try {
            return localStorage.getItem(this.COMPACT_ALBUM_KEY) === 'true';
        } catch {
            return false;
        }
    },

    setCompactAlbum(enabled) {
        localStorage.setItem(this.COMPACT_ALBUM_KEY, enabled ? 'true' : 'false');
    },
};

export const qualityBadgeSettings = createToggleSetting('show-quality-badges', true);

// System theme listener
if (typeof window !== 'undefined' && window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (themeManager.getTheme() === 'system') themeManager.applyTheme();
    });
}

export const fontSettings = {
    STORAGE_KEY: 'monochrome-font-config-v2',
    CUSTOM_FONTS_KEY: 'monochrome-custom-fonts',
    FONT_SIZE_KEY: 'monochrome-font-size',
    FONT_LINK_ID: 'monochrome-dynamic-font',
    FONT_FACE_ID: 'monochrome-dynamic-fontface',
    NOTO_FALLBACK:
        "'Noto Sans', 'Noto Sans SC', 'Noto Sans TC', 'Noto Sans HK', 'Noto Sans JP', 'Noto Sans KR', 'Noto Sans Hebrew', 'Noto Sans Arabic', 'Noto Sans Devanagari', 'Noto Sans Bengali', 'Noto Sans Thai', 'Noto Sans Tamil', 'Noto Sans Telugu', 'Noto Sans Gujarati', 'Noto Sans Kannada', 'Noto Sans Malayalam', 'Noto Sans Sinhala', 'Noto Sans Khmer', 'Noto Sans Lao', 'Noto Sans Myanmar', 'Noto Sans Georgian', 'Noto Sans Armenian', 'Noto Sans Ethiopic', system-ui, sans-serif",

    getDefaultConfig() {
        return {
            type: 'preset',
            family: 'Inter',
            fallback: 'sans-serif',
            weights: [400, 500, 600, 700, 800],
        };
    },

    /** Uses one family for all text. The default keeps its own display face for headings. */
    setFamily(value) {
        const { style } = document.documentElement;
        style.setProperty('--font-family', value);
        if (value.startsWith("'Inter'")) style.removeProperty('--font-display');
        else style.setProperty('--font-display', value);
    },

    getDefaultFontSize() {
        return 100; // 100% = default size
    },

    getFontSize() {
        try {
            const stored = localStorage.getItem(this.FONT_SIZE_KEY);
            if (stored) {
                const size = parseInt(stored, 10);
                if (!isNaN(size) && size >= 50 && size <= 200) {
                    return size;
                }
            }
        } catch {
            // ignore
        }
        return this.getDefaultFontSize();
    },

    setFontSize(size) {
        const parsed = parseInt(size, 10);
        const validSize = Math.max(50, Math.min(200, isNaN(parsed) ? 100 : parsed));
        localStorage.setItem(this.FONT_SIZE_KEY, validSize.toString());
        this.applyFontSize();
        return validSize;
    },

    applyFontSize() {
        const size = this.getFontSize();
        document.documentElement.style.setProperty('--font-size-scale', `${size}%`);
    },

    resetFontSize() {
        localStorage.removeItem(this.FONT_SIZE_KEY);
        this.applyFontSize();
        return this.getDefaultFontSize();
    },

    getConfig() {
        try {
            const stored = localStorage.getItem(this.STORAGE_KEY);
            if (stored) {
                return JSON.parse(stored);
            }
        } catch {
            // ignore
        }
        return this.getDefaultConfig();
    },

    setConfig(config) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(config));
    },

    parseGoogleFontsUrl(url) {
        try {
            if (url.includes('fonts.google.com/specimen/')) {
                const match = url.match(/specimen\/([^/?]+)/);
                if (match) {
                    return decodeURIComponent(match[1]).replace(/\+/g, ' ');
                }
            }
            if (url.includes('fonts.googleapis.com/css')) {
                const match = url.match(/family=([^&:]+)/);
                if (match) {
                    return decodeURIComponent(match[1]).replace(/\+/g, ' ').split(':')[0];
                }
            }
        } catch {
            // ignore
        }
        return null;
    },

    async loadGoogleFont(familyName) {
        // Validate familyName to prevent injection
        if (!familyName || typeof familyName !== 'string') {
            return;
        }
        // Only allow alphanumeric, spaces, and basic punctuation in font names
        const sanitizedFamily = familyName.replace(/[^a-zA-Z0-9\s\-_,.]/g, '');
        if (!sanitizedFamily) {
            return;
        }

        const encodedFamily = encodeURIComponent(sanitizedFamily);
        const url = `https://fonts.googleapis.com/css2?family=${encodedFamily}:wght@100;200;300;400;500;600;700;800;900&display=swap`;

        let link = document.getElementById(this.FONT_LINK_ID);
        if (!link) {
            link = document.createElement('link');
            link.id = this.FONT_LINK_ID;
            link.rel = 'stylesheet';
            document.head.appendChild(link);
        }

        link.href = url;

        this.setConfig({
            type: 'google',
            family: familyName,
            fallback: 'sans-serif',
            weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
        });

        this.setFamily(`'${familyName}', ${this.NOTO_FALLBACK}`);
    },

    async loadFontFromUrl(url, familyName) {
        const weights = [100, 200, 300, 400, 500, 600, 700, 800, 900];
        const fontFaceId = this.FONT_FACE_ID;

        let style = document.getElementById(fontFaceId);
        if (!style) {
            style = document.createElement('style');
            style.id = fontFaceId;
            document.head.appendChild(style);
        }

        const format = this.getFontFormat(url);
        const fontFamily = familyName || 'CustomFont';

        style.textContent = `
            @font-face {
                font-family: '${fontFamily}';
                src: url('${url}') format('${format}');
                font-weight: 100 900;
                font-style: normal;
                font-display: swap;
            }
        `;

        this.setConfig({
            type: 'url',
            family: fontFamily,
            url: url,
            fallback: 'sans-serif',
            weights: weights,
        });

        this.setFamily(`'${fontFamily}', ${this.NOTO_FALLBACK}`);
    },

    getFontFormat(url) {
        const ext = url.split('.').pop().toLowerCase();
        const formats = {
            woff2: 'woff2',
            woff: 'woff',
            ttf: 'truetype',
            otf: 'opentype',
        };
        return formats[ext] || 'woff2';
    },

    async saveUploadedFont(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const base64 = e.target.result;
                const fontId = 'uploaded-' + Date.now();
                const customFonts = this.getCustomFonts();

                customFonts[fontId] = {
                    name: file.name.replace(/\.[^/.]+$/, ''),
                    base64: base64,
                    format: this.getFontFormat(file.name),
                    size: file.size,
                    uploadedAt: Date.now(),
                };

                localStorage.setItem(this.CUSTOM_FONTS_KEY, JSON.stringify(customFonts));
                resolve({ id: fontId, ...customFonts[fontId] });
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    },

    getCustomFonts() {
        try {
            const stored = localStorage.getItem(this.CUSTOM_FONTS_KEY);
            return stored ? JSON.parse(stored) : {};
        } catch {
            return {};
        }
    },

    async loadUploadedFont(fontId) {
        const customFonts = this.getCustomFonts();
        const font = customFonts[fontId];

        if (!font) {
            throw new Error('Font not found');
        }

        const fontFamily = font.name || 'UploadedFont';
        const fontFaceId = this.FONT_FACE_ID;

        let style = document.getElementById(fontFaceId);
        if (!style) {
            style = document.createElement('style');
            style.id = fontFaceId;
            document.head.appendChild(style);
        }

        style.textContent = `
            @font-face {
                font-family: '${fontFamily}';
                src: url('${font.base64}') format('${font.format}');
                font-weight: 100 900;
                font-style: normal;
                font-display: swap;
            }
        `;

        this.setConfig({
            type: 'uploaded',
            family: fontFamily,
            fontId: fontId,
            fallback: 'sans-serif',
            weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
        });

        this.setFamily(`'${fontFamily}', ${this.NOTO_FALLBACK}`);
    },

    deleteUploadedFont(fontId) {
        const customFonts = this.getCustomFonts();
        delete customFonts[fontId];
        localStorage.setItem(this.CUSTOM_FONTS_KEY, JSON.stringify(customFonts));
    },

    loadPresetFont(family, fallback = 'sans-serif') {
        let link = document.getElementById(this.FONT_LINK_ID);
        if (link) {
            link.remove();
        }

        let style = document.getElementById(this.FONT_FACE_ID);
        if (style) {
            style.remove();
        }

        this.setConfig({
            type: 'preset',
            family: family,
            fallback: fallback,
            weights: [400, 500, 600, 700, 800],
        });

        const fontValue = family === 'monospace' ? 'monospace' : `'${family}', ${this.NOTO_FALLBACK}`;
        this.setFamily(fontValue);
    },

    loadAppleMusicFont() {
        const APPLE_FONT_LINK_ID = 'monochrome-apple-font';

        // Remove any existing dynamic font links
        let existingLink = document.getElementById(this.FONT_LINK_ID);
        if (existingLink) {
            existingLink.remove();
        }

        // Remove any existing @font-face styles
        let existingStyle = document.getElementById(this.FONT_FACE_ID);
        if (existingStyle) {
            existingStyle.remove();
        }

        // Load Apple font CSS
        let link = document.getElementById(APPLE_FONT_LINK_ID);
        if (!link) {
            link = document.createElement('link');
            link.id = APPLE_FONT_LINK_ID;
            link.rel = 'stylesheet';
            link.href = '/fonts/apple/sf-pro-display.css';
            document.head.appendChild(link);
        }

        this.setConfig({
            type: 'preset',
            family: 'Apple Music',
            fallback: 'sans-serif',
            weights: [400, 500, 600, 700],
        });

        this.setFamily(`'SF Pro Display', ${this.NOTO_FALLBACK}`);
    },

    async applyFont() {
        const config = this.getConfig();

        switch (config.type) {
            case 'google':
                await this.loadGoogleFont(config.family);
                break;
            case 'url':
                await this.loadFontFromUrl(config.url, config.family);
                break;
            case 'uploaded':
                await this.loadUploadedFont(config.fontId);
                break;
            case 'preset':
            default:
                if (config.family === 'Apple Music') {
                    this.loadAppleMusicFont();
                } else {
                    this.loadPresetFont(config.family, config.fallback);
                }
                break;
        }
    },

    getUploadedFontList() {
        const fonts = this.getCustomFonts();
        return Object.entries(fonts).map(([id, font]) => ({
            id,
            name: font.name,
            size: font.size,
            uploadedAt: font.uploadedAt,
        }));
    },
};
