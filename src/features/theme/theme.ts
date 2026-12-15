import { useLayoutEffect, useMemo, useSyncExternalStore } from 'react';
import { DEFAULT_CUSTOM_THEME, type CustomTheme, type Theme } from '@/engine/storage/settings-schema';
import {
    googleFontStylesheet,
    luminance,
    mix,
    normalizeHex,
    validateTheme,
    type ThemeSpec,
} from '@/engine/theme/model';
import type { MessageKey } from '@/i18n/keys';
import { useSetting } from '@/stores/settings';

export const THEME_LABELS: Record<Theme, MessageKey> = {
    system: 'settings.appearance.theme.options.system',
    monochrome: 'settings.appearance.theme.options.monochrome',
    white: 'settings.appearance.theme.options.white',
    dark: 'settings.appearance.theme.options.dark',
    ocean: 'settings.appearance.theme.options.ocean',
    purple: 'settings.appearance.theme.options.purple',
    forest: 'settings.appearance.theme.options.forest',
    mocha: 'settings.appearance.theme.options.mocha',
    machiatto: 'settings.appearance.theme.options.machiatto',
    frappe: 'settings.appearance.theme.options.frappe',
    latte: 'settings.appearance.theme.options.latte',
    custom: 'settings.appearance.theme.options.custom',
};

const LIGHT_THEMES = new Set<Theme>(['white', 'latte']);

const darkQuery = () => matchMedia('(prefers-color-scheme: dark)');

const subscribeScheme = (onChange: () => void) => {
    const query = darkQuery();
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
};

const useSystemDark = () => useSyncExternalStore(subscribeScheme, () => darkQuery().matches);

const hexRgb = (hex: string): string => {
    const value = Number.parseInt(hex.slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255].join(' ');
};

export const legacyTheme = (input: Partial<CustomTheme>): ThemeSpec => {
    const theme = { ...DEFAULT_CUSTOM_THEME, ...input };
    const shade = (amount: number) =>
        mix(normalizeHex(theme.foreground) ?? '#fafafa', normalizeHex(theme.background) ?? '#000000', amount);
    return validateTheme({
        colors: {
            background: theme.background,
            surface: shade(0.06),
            surface2: theme.secondary,
            surface3: shade(0.16),
            border: theme.border,
            text: theme.foreground,
            muted: shade(0.62),
            accent: theme.highlight,
            onAccent: luminance(normalizeHex(theme.highlight) ?? '#ffffff') > 0.4 ? '#000000' : '#ffffff',
        },
    });
};

export const useActiveThemeSpec = (): ThemeSpec => {
    const spec = useSetting('themeSpec');
    const legacy = useSetting('customTheme');
    return useMemo(() => (spec ? validateTheme(spec) : legacyTheme(legacy)), [spec, legacy]);
};

const COVER_RADIUS = { rounded: null, square: '0px', circle: '50%' } as const;
const CARD_SCALE = { small: 0.78, medium: 1, large: 1.3 } as const;

const specVars = (spec: ThemeSpec): Record<string, string> => {
    const c = spec.colors;
    const vars: Record<string, string> = {
        '--color-bg': c.background,
        '--color-fg': c.text,
        '--fg-rgb': hexRgb(c.text),
        '--color-surface': c.surface,
        '--color-surface-2': c.surface2,
        '--color-surface-3': c.surface3,
        '--color-border': c.border,
        '--color-muted': c.muted,
        '--custom-accent-rgb': hexRgb(c.accent),
        '--custom-on-primary': c.onAccent,
        '--color-danger': c.danger,
        '--color-like': c.danger,
        '--logo-filter': spec.scheme === 'light' ? 'invert(0.9)' : 'none',
        'color-scheme': spec.scheme,
        '--theme-text': String(spec.scale.text),
        '--theme-radius': String(spec.scale.radius),
        '--theme-density': String(spec.scale.density),
        '--theme-weight': String(spec.scale.weight),
        '--theme-cards': String(CARD_SCALE[spec.layout.cards]),
        '--theme-glow': String(spec.effects.glow),
    };
    const cover = COVER_RADIUS[spec.layout.covers];
    if (cover) vars['--cover-radius'] = cover;
    if (spec.fonts.body) vars['--theme-font'] = `'${spec.fonts.body}', var(--font-sans)`;
    if (spec.fonts.display) vars['--font-display'] = `'${spec.fonts.display}', var(--theme-font, var(--font-family))`;
    return vars;
};

const specAttributes = (spec: ThemeSpec): Record<string, string | null> => ({
    'data-theme-spec': '',
    'data-ui-sidebar': spec.layout.sidebar === 'left' ? null : spec.layout.sidebar,
    'data-ui-player': spec.layout.player === 'floating' ? null : spec.layout.player,
    'data-ui-headings': spec.layout.headings === 'normal' ? null : spec.layout.headings,
    'data-ui-shadows': spec.effects.shadows ? null : 'off',
    'data-ui-borders': spec.effects.borders ? null : 'off',
    'data-ui-blur': spec.effects.blur ? null : 'off',
    'data-ui-glow': spec.effects.glow > 0 ? '' : null,
});

export const applyThemeSpec = (spec: ThemeSpec): (() => void) => {
    const root = document.documentElement;
    const vars = specVars(spec);
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    const attributes = specAttributes(spec);
    for (const [name, value] of Object.entries(attributes)) if (value !== null) root.setAttribute(name, value);
    const href = googleFontStylesheet([spec.fonts.body, spec.fonts.display].filter((font) => font !== 'Inter'));
    let link: HTMLLinkElement | null = null;
    if (href) {
        link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.dataset.themeFonts = '';
        document.head.append(link);
    }
    return () => {
        for (const name of Object.keys(vars)) root.style.removeProperty(name);
        for (const name of Object.keys(attributes)) root.removeAttribute(name);
        link?.remove();
    };
};

export const useResolvedTheme = (): { theme: Exclude<Theme, 'system'>; light: boolean } => {
    const setting = useSetting('theme');
    const spec = useActiveThemeSpec();
    const systemDark = useSystemDark();
    const systemTheme = systemDark ? 'monochrome' : 'white';
    const theme = setting === 'system' ? systemTheme : setting;
    const light = theme === 'custom' ? spec.scheme === 'light' : LIGHT_THEMES.has(theme);
    return { theme, light };
};

export const useThemeSync = (): void => {
    const { theme } = useResolvedTheme();
    const spec = useActiveThemeSpec();

    useLayoutEffect(() => {
        const root = document.documentElement;
        root.setAttribute('data-theme', theme);
        const cleanup = theme === 'custom' ? applyThemeSpec(spec) : null;
        const background = getComputedStyle(root).getPropertyValue('--color-bg').trim();
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
        return () => cleanup?.();
    }, [theme, spec]);
};
