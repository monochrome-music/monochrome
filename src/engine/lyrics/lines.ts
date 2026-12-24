import { parseLrc } from './lrc';
import { parseTtml } from './ttml';
import type { LyricLine, LyricsData } from './types';

export const lyricLines = (lyrics: LyricsData | null | undefined): LyricLine[] => {
    const synced = parseLrc(lyrics?.synced);
    return synced.length ? synced : parseTtml(lyrics?.ttml).sort((a, b) => a.timeMs - b.timeMs);
};

export const activeLine = (lines: readonly LyricLine[], ms: number): number =>
    lines.findLastIndex((line) => line.timeMs <= ms);
