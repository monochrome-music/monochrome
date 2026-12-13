import { describe, expect, it } from 'vitest';
import type { Track } from '@/engine/types';
import { trackInfo } from './trackInfo';

const base: Track = {
    kind: 'track',
    id: '42',
    title: 'Song',
    version: null,
    duration: 125,
    explicit: false,
    isrc: 'USABC1234567',
    artist: { id: '1', name: 'A' },
    artists: [
        { id: '1', name: 'A' },
        { id: '2', name: 'B' },
    ],
    album: { id: '7', title: 'Record', cover: null, releaseDate: null, label: 'Lbl', copyright: null },
    trackNumber: 3,
    discNumber: 1,
    unavailable: false,
    audioQuality: 'LOSSLESS',
    recordingId: null,
    copyrights: [],
    source: { type: 'catalog' },
};

const value = (rows: [string, string][], label: string) => rows.find(([key]) => key === label)?.[1];

describe('trackInfo', () => {
    it('describes catalog tracks', () => {
        const info = trackInfo(base);
        expect(value(info.rows, 'Artist')).toBe('A, B');
        expect(value(info.rows, 'Album')).toBe('Record');
        expect(value(info.rows, 'Release Date')).toBe('Unknown');
        expect(value(info.rows, 'Duration')).toBe('2:05');
        expect(value(info.rows, 'Quality')).toBe('Lossless');
        expect(value(info.rows, 'Label')).toBe('Lbl');
        expect(value(info.rows, 'Explicit')).toBeUndefined();
        expect(value(info.rows, 'Version')).toBeUndefined();
        expect(info.ids).toEqual([
            ['Track ID', '42'],
            ['Album ID', '7'],
        ]);
    });

    it('uses the served stream for quality when known', () => {
        const info = trackInfo(base, {
            codec: 'flac',
            lossless: true,
            bitDepth: 24,
            sampleRateHz: 96000,
            bitrateKbps: null,
            channels: 2,
            source: 'qobuz',
        });
        expect(value(info.rows, 'Quality')).toBe('FLAC 24/96');
        expect(value(info.rows, 'Bit depth')).toBe('24-bit');
    });

    it('describes tracker tracks with era, timeline, notes and source', () => {
        const info = trackInfo({
            ...base,
            id: 'tracker-sheet-Era-0',
            source: {
                type: 'tracker',
                audioUrl: null,
                tracker: {
                    sheetId: 'sheet',
                    artistName: 'A',
                    era: 'Era',
                    timeline: 'Leaked 2020',
                    description: 'A note',
                    sourceUrl: 'https://example.com/x',
                    category: 'CDQ',
                    quality: 'CDQ',
                    availableLength: 'Full',
                },
            },
        });
        expect(value(info.rows, 'Era')).toBe('Era');
        expect(value(info.rows, 'Timeline')).toBe('Leaked 2020');
        expect(value(info.rows, 'Album')).toBeUndefined();
        expect(info.notes).toBe('A note');
        expect(info.sourceUrl).toBe('https://example.com/x');
        expect(info.ids).toEqual([['Track ID', 'tracker-sheet-Era-0']]);
    });
});
