import type { Track } from '../types';
import { escapeHtml } from '@/lib/text';
import { getTrackArtists, getTrackTitle } from '@/lib/track';
import { parseLrc } from './lrc';
import type { LyricLine, LyricWord, LyricsData } from './types';

const AGENT_PREFIX = /^\s*V\s?(\d+)\s*[:\-–—]\s*/i;

const pad = (value: number, length = 2): string => String(value).padStart(length, '0');

export const formatTtmlTime = (seconds: number): string => {
    const totalMs = Math.max(0, Math.round(seconds * 1000));
    const totalSeconds = Math.floor(totalMs / 1000);
    const totalMinutes = Math.floor(totalSeconds / 60);
    return `${pad(Math.floor(totalMinutes / 60))}:${pad(totalMinutes % 60)}:${pad(totalSeconds % 60)}.${pad(totalMs % 1000, 3)}`;
};

interface Paragraph {
    begin: number;
    end: number;
    agent: string;
    text: string;
    words: LyricWord[];
}

const toParagraphs = (lines: LyricLine[], duration: number): Paragraph[] =>
    lines.map((line, i) => {
        const begin = line.timeMs / 1000;
        const match = line.text.match(AGENT_PREFIX);
        const agent = match ? `v${parseInt(match[1] ?? '', 10)}` : '';
        const text = match ? line.text.slice(match[0].length) : line.text;
        const next = lines[i + 1];
        let end = next ? next.timeMs / 1000 : begin + 4;
        if (Number.isFinite(duration) && duration > begin) end = Math.min(end, duration);
        if (!(end > begin)) end = begin + 1;
        return { begin, end, agent, text, words: match ? [] : line.words };
    });

const paragraphBody = ({ end, text, words }: Paragraph): string => {
    if (words.length < 2) return escapeHtml(text);
    return words
        .map((word, i) => {
            const begin = word.timeMs / 1000;
            const until = Math.max(begin, (words[i + 1]?.timeMs ?? end * 1000) / 1000);
            const space = /\s$/.test(word.text) && i < words.length - 1 ? ' ' : '';
            return `<span begin="${formatTtmlTime(begin)}" end="${formatTtmlTime(until)}">${escapeHtml(word.text.trim())}</span>${space}`;
        })
        .join('');
};

export const buildTtml = (lyrics: LyricsData | null | undefined, track: Track): string | null => {
    if (lyrics?.ttml) return lyrics.ttml;
    const lines = parseLrc(lyrics?.synced);
    if (!lines.length) return null;
    const paragraphs = toParagraphs(lines, track.duration);
    const agents = [...new Set(paragraphs.map((p) => p.agent).filter(Boolean))];
    const artist = getTrackArtists(track);
    const out = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xml:lang="">',
        '<head>',
        '<metadata>',
        `<ttm:title>${escapeHtml(getTrackTitle(track))}</ttm:title>`,
        ...(artist ? [`<ttm:copyright>${escapeHtml(artist)}</ttm:copyright>`] : []),
        ...agents.map((agent) => `<ttm:agent type="person" xml:id="${agent}"/>`),
        '</metadata>',
        '</head>',
        '<body>',
        '<div>',
        ...paragraphs.map((p) => {
            const agent = p.agent ? ` ttm:agent="${p.agent}"` : '';
            return `<p begin="${formatTtmlTime(p.begin)}" end="${formatTtmlTime(p.end)}"${agent}>${paragraphBody(p)}</p>`;
        }),
        '</div>',
        '</body>',
        '</tt>',
    ];
    return out.join('\n');
};

export const parseTtmlTime = (value: string | null): number | null => {
    if (!value) return null;
    const trimmed = value.trim();
    const offset = trimmed.match(/^(\d+(?:\.\d+)?)(h|m|s|ms)$/);
    if (offset) {
        const scale = { h: 3600000, m: 60000, s: 1000, ms: 1 }[offset[2] as 'h' | 'm' | 's' | 'ms'];
        return Math.round(Number(offset[1]) * scale);
    }
    const parts = trimmed.split(':').map(Number);
    if (!parts.length || parts.some((part) => !Number.isFinite(part))) return null;
    return Math.round(parts.reduce((total, part) => total * 60 + part, 0) * 1000);
};

const wordsOf = (paragraph: Element): LyricWord[] =>
    [...paragraph.getElementsByTagName('span')].flatMap((span) => {
        const timeMs = parseTtmlTime(span.getAttribute('begin'));
        const text = span.textContent ?? '';
        return timeMs === null || !text.trim() ? [] : [{ timeMs, text }];
    });

export const parseTtml = (xml: string | null | undefined): LyricLine[] => {
    if (!xml || /<!(?:ENTITY|DOCTYPE)/.test(xml)) return [];
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) return [];
    const lines: LyricLine[] = [];
    for (const paragraph of doc.getElementsByTagName('p')) {
        const timeMs = parseTtmlTime(paragraph.getAttribute('begin'));
        const text = (paragraph.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (timeMs === null || !text) continue;
        lines.push({
            timeMs,
            endMs: parseTtmlTime(paragraph.getAttribute('end')),
            text,
            agent: paragraph.getAttribute('ttm:agent'),
            words: wordsOf(paragraph),
        });
    }
    return lines.sort((a, b) => a.timeMs - b.timeMs);
};
