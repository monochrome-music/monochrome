import { json } from '../storage/codecs';
import { defineSetting, getSetting } from '../storage/settings';

export const LYRICS_PROVIDERS = {
    lrcred: 'lrc.red',
    apple: 'Apple Music',
    bini: 'BiniLyrics',
    spicy: 'Spicy Lyrics',
    unison: 'Unison',
    lyricsplus: 'LyricsPlus',
    lrclib: 'LRCLIB',
    genius: 'Genius',
} as const;

export type LyricsProviderId = keyof typeof LYRICS_PROVIDERS;

export interface LyricsProviderPref {
    id: LyricsProviderId;
    enabled: boolean;
}

const DEFAULTS: LyricsProviderPref[] = (Object.keys(LYRICS_PROVIDERS) as LyricsProviderId[]).map((id) => ({
    id,
    enabled: true,
}));

const isPref = (value: unknown): value is LyricsProviderPref =>
    typeof value === 'object' &&
    value !== null &&
    typeof (value as LyricsProviderPref).id === 'string' &&
    Object.hasOwn(LYRICS_PROVIDERS, (value as LyricsProviderPref).id);

export const normalizeProviders = (saved: unknown): LyricsProviderPref[] => {
    const prefs = new Map<LyricsProviderId, LyricsProviderPref>();
    for (const pref of [...(Array.isArray(saved) ? saved : []).filter(isPref), ...DEFAULTS])
        if (!prefs.has(pref.id)) prefs.set(pref.id, { id: pref.id, enabled: pref.enabled !== false });
    return [...prefs.values()];
};

export const LYRICS_PROVIDER_ORDER = defineSetting<LyricsProviderPref[]>({
    key: 'lyricsProviders',
    codec: json<LyricsProviderPref[]>(),
    fallback: DEFAULTS,
    normalize: normalizeProviders,
});

export const providerOf = (label: string): LyricsProviderId => {
    const name = label.trim().toLowerCase();
    if (name === 'lrc.red') return 'lrcred';
    if (name.startsWith('spicy')) return 'spicy';
    if (name.includes('apple')) return 'apple';
    if (name.includes('bini')) return 'bini';
    if (name.includes('unison')) return 'unison';
    if (name.startsWith('lrclib')) return 'lrclib';
    if (name.startsWith('genius')) return 'genius';
    return 'lyricsplus';
};

const keyOf = (prefs: readonly LyricsProviderPref[]): string =>
    prefs.map((pref) => `${pref.enabled ? '' : '-'}${pref.id}`).join(',');

export const providerPrefsKey = (): string => keyOf(getSetting(LYRICS_PROVIDER_ORDER));

export const hasCustomProviders = (): boolean => providerPrefsKey() !== keyOf(DEFAULTS);

export const applyProviderPrefs = <T extends { source: string; timing?: number }>(sources: readonly T[]): T[] => {
    if (!hasCustomProviders()) return [...sources];
    const order = getSetting(LYRICS_PROVIDER_ORDER)
        .filter((pref) => pref.enabled)
        .map((pref) => pref.id);
    const rank = (source: T) => order.indexOf(providerOf(source.source));
    return sources
        .filter((source) => rank(source) >= 0)
        .sort((a, b) => (a.timing ?? 0) - (b.timing ?? 0) || rank(a) - rank(b));
};
