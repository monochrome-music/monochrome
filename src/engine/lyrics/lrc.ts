import type { Track } from '../types';
import { getTrackArtists, getTrackTitle } from '@/lib/track';
import type { LyricLine, LyricWord, LyricsData } from './types';

const LINE_TIME = /\[(\d+):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const WORD_TIME = /<(\d+):(\d{1,2})(?:[.:](\d{1,3}))?>/g;

const toMs = (minutes: string, seconds: string, fraction = ''): number =>
    Number(minutes) * 60000 + Number(seconds) * 1000 + (fraction ? Math.round(Number(`0.${fraction}`) * 1000) : 0);

const parseWords = (body: string): { text: string; words: LyricWord[] } => {
    const marks = [...body.matchAll(WORD_TIME)];
    if (!marks.length) return { text: body.trim(), words: [] };
    const words: LyricWord[] = [];
    marks.forEach((mark, i) => {
        const start = (mark.index ?? 0) + mark[0].length;
        const end = marks[i + 1]?.index ?? body.length;
        const text = body.slice(start, end);
        if (text.trim()) words.push({ timeMs: toMs(mark[1] ?? '0', mark[2] ?? '0', mark[3]), text });
    });
    const text = body.replace(WORD_TIME, '').replace(/\s+/g, ' ').trim();
    return { text, words };
};

export const parseLrc = (lrc: string | null | undefined): LyricLine[] => {
    if (!lrc) return [];
    const lines: LyricLine[] = [];
    for (const raw of lrc.split(/\r?\n/)) {
        const stamps = [...raw.matchAll(LINE_TIME)];
        if (!stamps.length) continue;
        const body = raw.replace(LINE_TIME, '');
        const { text, words } = parseWords(body);
        if (!text) continue;
        for (const stamp of stamps) {
            lines.push({
                timeMs: toMs(stamp[1] ?? '0', stamp[2] ?? '0', stamp[3]),
                endMs: null,
                text,
                agent: null,
                words,
            });
        }
    }
    return lines.sort((a, b) => a.timeMs - b.timeMs);
};

export const buildLrc = (lyrics: LyricsData | null | undefined, track: Track): string | null => {
    if (!lyrics?.synced) return null;
    return [
        `[ti:${getTrackTitle(track)}]`,
        `[ar:${getTrackArtists(track)}]`,
        `[al:${track.album?.title || 'Unknown Album'}]`,
        `[by:${lyrics.provider || 'Unknown'}]`,
        '',
        lyrics.synced,
    ].join('\n');
};
