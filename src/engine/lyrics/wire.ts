import { escapeHtml } from '@/lib/text';
import { getTrackArtists, getTrackTitle } from '@/lib/track';
import type { Track } from '../types';
import { parseLrc } from './lrc';
import type { WireSource } from './remote';
import { formatTtmlTime, parseTtml } from './ttml';
import type { LyricLine } from './types';

interface TimedText {
    begin: number;
    end: number;
    text: string;
}

interface TimedLine extends TimedText {
    voice: string | null;
    words: TimedText[];
    background: TimedText[];
}

type Raw = Record<string, unknown>;

const isRaw = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value);

const rawList = (value: unknown): Raw[] => (Array.isArray(value) ? value.filter(isRaw) : []);

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

const number = (value: unknown, fallback: number): number => {
    const parsed = value === null || value === undefined || value === '' ? NaN : Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
};

const millis = (value: unknown, fallback: number): number => {
    const parsed = number(value, NaN);
    if (Number.isNaN(parsed)) return fallback;
    return Number.isInteger(parsed) ? parsed : Math.round(parsed * 1000);
};

const fromLrcRed = (body: unknown): TimedLine[] => {
    const lyrics = isRaw(body) && isRaw(body.lyrics) ? body.lyrics : {};
    return rawList(lyrics.lines).flatMap((line) => {
        const begin = number(line.begin, 0);
        const end = number(line.end, begin);
        const groups = lyrics.sync === 'word' && Array.isArray(line.words) ? line.words : [];
        const words = groups.flatMap((group, index) => {
            const parts = rawList(group);
            return parts.map((part, i) => ({
                begin: number(part.begin, begin),
                end: number(part.end, end),
                text: `${text(part.text)}${i === parts.length - 1 && index < groups.length - 1 ? ' ' : ''}`,
            }));
        });
        return text(line.text).trim()
            ? [{ begin, end, text: text(line.text).trim(), voice: text(line.voice) || null, words, background: [] }]
            : [];
    });
};

const fromKpoe = (body: unknown): TimedLine[] => {
    const payload = isRaw(body) ? body : {};
    const nested = isRaw(payload.data) ? payload.data.lyrics : payload.data;
    const lineOnly = text(payload.type).toLowerCase() === 'line';
    return rawList(Array.isArray(payload.lyrics) ? payload.lyrics : nested).flatMap((line) => {
        const begin = millis(line.time, 0);
        const end = millis(line.endTime, begin + millis(line.duration, 0));
        const syllables = lineOnly ? [] : rawList(Array.isArray(line.syllabus) ? line.syllabus : line.words);
        const timed = (background: boolean): TimedText[] =>
            syllables
                .filter((syllable) => Boolean(syllable.isBackground) === background)
                .map((syllable) => {
                    const start = millis(syllable.time, begin);
                    return {
                        begin: start / 1000,
                        end: (start + millis(syllable.duration, 0)) / 1000,
                        text: text(syllable.text),
                    };
                });
        const voice = isRaw(line.element) ? text(line.element.singer) || null : null;
        return text(line.text).trim()
            ? [
                  {
                      begin: begin / 1000,
                      end: end / 1000,
                      text: text(line.text).trim(),
                      voice,
                      words: timed(false),
                      background: timed(true),
                  },
              ]
            : [];
    });
};

const linesOf = (source: WireSource): TimedLine[] => {
    if (source.kind === 'lrcred') return fromLrcRed(source.body);
    if (source.kind === 'kpoe') return fromKpoe(source.body);
    return [];
};

const spans = (words: readonly TimedText[]): string =>
    words
        .filter((word) => word.text.trim())
        .map((word) => {
            const space = /\s$/.test(word.text) ? ' ' : '';
            const begin = formatTtmlTime(word.begin);
            const end = formatTtmlTime(Math.max(word.begin, word.end));
            return `<span begin="${begin}" end="${end}">${escapeHtml(word.text.trim())}</span>${space}`;
        })
        .join('')
        .trim();

const paragraph = (line: TimedLine, agents: ReadonlyMap<string, string>): string => {
    const agent = line.voice ? ` ttm:agent="${agents.get(line.voice)}"` : '';
    const main = spans(line.words) || escapeHtml(line.text);
    const background = spans(line.background);
    const extra = background ? `<span ttm:role="x-bg">${background}</span>` : '';
    return `<p begin="${formatTtmlTime(line.begin)}" end="${formatTtmlTime(line.end)}"${agent}>${main}${extra}</p>`;
};

const wordTtml = (lines: readonly TimedLine[], track: Track): string => {
    const voices = [...new Set(lines.flatMap((line) => (line.voice ? [line.voice] : [])))];
    const agents = new Map(voices.map((voice, index) => [voice, `v${index + 1}`]));
    const artist = getTrackArtists(track);
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xmlns:itunes="http://music.apple.com/lyric-ttml-internal" itunes:timing="Word" xml:lang="">',
        '<head>',
        '<metadata>',
        `<ttm:title>${escapeHtml(getTrackTitle(track))}</ttm:title>`,
        ...(artist ? [`<ttm:copyright>${escapeHtml(artist)}</ttm:copyright>`] : []),
        ...[...agents.values()].map((agent) => `<ttm:agent type="person" xml:id="${agent}"/>`),
        '</metadata>',
        '</head>',
        '<body>',
        '<div>',
        ...lines.map((line) => paragraph(line, agents)),
        '</div>',
        '</body>',
        '</tt>',
    ].join('\n');
};

export const wordSyncedTtml = (source: WireSource, track: Track): string | null => {
    if (source.kind === 'ttml')
        return typeof source.body === 'string' && parseTtml(source.body).some((line) => line.words.length > 1)
            ? source.body
            : null;
    const lines = linesOf(source);
    return lines.some((line) => line.words.length > 1) ? wordTtml(lines, track) : null;
};

const lrcTime = (ms: number): string => {
    const total = Math.max(0, Math.round(ms / 10));
    const pad = (value: number) => String(value).padStart(2, '0');
    return `[${pad(Math.floor(total / 6000))}:${pad(Math.floor(total / 100) % 60)}.${pad(total % 100)}]`;
};

export const sourceText = (source: WireSource): { synced: string | null; plain: string | null } | null => {
    const body = typeof source.body === 'string' ? source.body : '';
    if (source.kind === 'plain') return body.trim() ? { synced: null, plain: body } : null;
    const lines: Pick<LyricLine, 'timeMs' | 'text'>[] =
        source.kind === 'lrc'
            ? parseLrc(body)
            : source.kind === 'ttml'
              ? parseTtml(body)
              : linesOf(source).map((line) => ({ timeMs: line.begin * 1000, text: line.text }));
    if (!lines.length) return null;
    const plain = lines.map((line) => line.text).join('\n');
    const timed = lines.some((line) => line.timeMs > 0);
    const synced = source.kind === 'lrc' ? body : lines.map((l) => `${lrcTime(l.timeMs)}${l.text}`).join('\n');
    return { synced: timed ? synced : null, plain };
};
