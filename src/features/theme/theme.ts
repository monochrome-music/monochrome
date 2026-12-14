import { useEffect, useSyncExternalStore } from 'react';
import { DEFAULT_CUSTOM_THEME, type CustomTheme, type Theme } from '@/engine/storage/settings-schema';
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

const CUSTOM_PROPERTIES = [
    '--color-bg',
    '--color-fg',
    '--fg-rgb',
    '--color-surface',
    '--color-surface-2',
    '--color-surface-3',
    '--color-border',
    '--color-muted',
    '--custom-accent-rgb',
    '--custom-on-primary',
    '--logo-filter',
] as const;

const darkQuery = () => matchMedia('(prefers-color-scheme: dark)');

const subscribeScheme = (onChange: () => void) => {
    const query = darkQuery();
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
};

const useSystemDark = () => useSyncExternalStore(subscribeScheme, () => darkQuery().matches);

const hexRgb = (hex: string): [number, number, number] => {
    const value = Number.parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

const brightness = (hex: string) => {
    const [r, g, b] = hexRgb(hex);
    return (r * 299 + g * 587 + b * 114) / 1000;
};

export const withCustomDefaults = (theme: Partial<CustomTheme>): CustomTheme => ({ ...DEFAULT_CUSTOM_THEME, ...theme });

const customThemeVars = (input: Partial<CustomTheme>): Record<(typeof CUSTOM_PROPERTIES)[number], string> => {
    const theme = withCustomDefaults(input);
    const mix = (amount: number) => `color-mix(in srgb, ${theme.foreground} ${amount}%, ${theme.background})`;
    return {
        '--color-bg': theme.background,
        '--color-fg': theme.foreground,
        '--fg-rgb': hexRgb(theme.foreground).join(' '),
        '--color-surface': mix(6),
        '--color-surface-2': theme.secondary,
        '--color-surface-3': mix(16),
        '--color-border': theme.border,
        '--color-muted': mix(62),
        '--custom-accent-rgb': hexRgb(theme.highlight).join(' '),
        '--custom-on-primary': brightness(theme.highlight) > 128 ? '#000' : '#fff',
        '--logo-filter': brightness(theme.background) > 128 ? 'invert(0.9)' : 'none',
    };
};

export const useResolvedTheme = (): { theme: Exclude<Theme, 'system'>; light: boolean } => {
    const setting = useSetting('theme');
    const custom = useSetting('customTheme');
    const systemDark = useSystemDark();
    const systemTheme = systemDark ? 'monochrome' : 'white';
    const theme = setting === 'system' ? systemTheme : setting;
    const light =
        theme === 'custom' ? brightness(withCustomDefaults(custom).background) > 128 : LIGHT_THEMES.has(theme);
    return { theme, light };
};

export const useThemeSync = (): void => {
    const { theme } = useResolvedTheme();
    const custom = useSetting('customTheme');

    useEffect(() => {
        const root = document.documentElement;
        root.setAttribute('data-theme', theme);
        if (theme === 'custom') {
            for (const [name, value] of Object.entries(customThemeVars(custom))) root.style.setProperty(name, value);
        }
        const background = getComputedStyle(root).getPropertyValue('--color-bg').trim();
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
        return () => {
            if (theme === 'custom') for (const name of CUSTOM_PROPERTIES) root.style.removeProperty(name);
        };
    }, [theme, custom]);
};
