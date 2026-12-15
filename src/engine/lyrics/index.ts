export type { LyricsData } from './types';
export { fetchLyrics, embeddedLyricsText } from './fetch';
export { buildLrc } from './lrc';
export { buildTtml } from './ttml';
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
export { containsAsianText } from './script';
export { syncLyricsClock } from './clock';
export { toRomaji } from './romaji';
