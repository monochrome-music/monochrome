export type { LyricsData } from './types';
export { fetchLyrics, embeddedLyricsText } from './fetch';
export { buildLrc } from './lrc';
export { buildTtml } from './ttml';
export { activeLine, lyricLines } from './lines';
export {
    LYRICS_SETTINGS,
    LYRICS_SCALE,
    OFFSET_STEP_MS,
    adjustLyricsScale,
    clampLyricsScale,
    getLyricsOffset,
    setLyricsOffset,
    formatLyricsOffset,
} from './prefs';
export {
    LYRICS_PROVIDERS,
    LYRICS_PROVIDER_ORDER,
    providerPrefsKey,
    type LyricsProviderId,
    type LyricsProviderPref,
} from './providers';
export { containsAsianText } from './script';
export { syncLyricsClock } from './clock';
export { toRomaji } from './romaji';
