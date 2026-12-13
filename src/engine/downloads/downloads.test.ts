import { describe, expect, test } from 'vitest';
import type { Track } from '@/engine/types';
import { formatPathTemplate } from '@/lib/template';
import { buildTrackFilename } from './filename';
import { stripFlacMetadata } from './flac';
import { generateCUE, generateM3U, generateM3U8 } from './playlist-files';

const track = (overrides: Partial<Track> = {}): Track => ({
    kind: 'track',
    id: '1',
    title: 'Song',
    version: null,
    duration: 200.4,
    explicit: false,
    isrc: null,
    artist: { id: 'a', name: 'Artist' },
    artists: [
        { id: 'a', name: 'Artist' },
        { id: 'b', name: 'Guest' },
    ],
    album: { id: 'al', title: 'Album', cover: null, releaseDate: '2020-01-01', label: null, copyright: null },
    trackNumber: 3,
    discNumber: 1,
    unavailable: false,
    audioQuality: 'LOSSLESS',
    recordingId: null,
    copyrights: [],
    source: { type: 'catalog' },
    ...overrides,
});

describe('filename templates', () => {
    test('uses the default template with zero padding', () => {
        expect(buildTrackFilename('{trackNumber} - {artist} - {title}', track(), 'flac')).toBe(
            '03 - Artist - Song.flac'
        );
    });

    test('sequence numbers, versions, disc numbers and sanitizing', () => {
        const t = track({ title: 'A/B: C?', version: 'Live', discNumber: 2 });
        expect(buildTrackFilename('{discNumber}-{trackNumber} {title} [{album}]', t, 'm4a', 12)).toBe(
            '2-12 A_B_ C_ (Live) [Album].m4a'
        );
    });

    test('folder templates drop empty and traversal segments', () => {
        expect(
            formatPathTemplate('{albumArtist}/../{albumTitle} ({year})', {
                albumTitle: 'X',
                albumArtist: 'Y',
                year: 2020,
            })
        ).toBe('Y/X (2020)');
    });
});

const flacBlock = (type: number, size: number, last = false) => [
    (last ? 0x80 : 0) | type,
    (size >> 16) & 0xff,
    (size >> 8) & 0xff,
    size & 0xff,
    ...new Array<number>(size).fill(type + 1),
];

describe('stripFlacMetadata', () => {
    test('drops seek table, comments and pictures and appends an empty comment block', () => {
        const input = new Uint8Array([
            0x66,
            0x4c,
            0x61,
            0x43,
            ...flacBlock(0, 34),
            ...flacBlock(3, 18),
            ...flacBlock(4, 20),
            ...flacBlock(6, 30, true),
            0xff,
            0xf8,
            0x01,
            0x02,
        ]);
        const output = stripFlacMetadata(input);
        expect(Array.from(output.subarray(0, 4))).toEqual([0x66, 0x4c, 0x61, 0x43]);
        expect(output[4]).toBe(0);
        const commentHeader = 4 + 4 + 34;
        expect(output[commentHeader]).toBe(0x84);
        const size =
            ((output[commentHeader + 1] ?? 0) << 16) |
            ((output[commentHeader + 2] ?? 0) << 8) |
            (output[commentHeader + 3] ?? 0);
        expect(size).toBe(1024);
        const vendor = new TextDecoder().decode(output.subarray(commentHeader + 8, commentHeader + 18));
        expect(vendor).toBe('Monochrome');
        expect(Array.from(output.subarray(-4))).toEqual([0xff, 0xf8, 0x01, 0x02]);
        expect(output.length).toBe(4 + 38 + 4 + 1024 + 4);
    });

    test('rejects non-FLAC input', () => {
        expect(() => stripFlacMetadata(new Uint8Array([1, 2, 3, 4, 5]))).toThrow();
    });
});

describe('playlist files', () => {
    const tracks = [track(), track({ id: '2', title: 'Other', trackNumber: 4, duration: 61 })];
    const info = { title: 'Mix: One', artist: 'Artist' };

    test('M3U skips failed tracks and lists durations', () => {
        const m3u = generateM3U(info, tracks, ['03 - Artist - Song.flac', null]);
        expect(m3u).toContain('#PLAYLIST:Mix_ One');
        expect(m3u).toContain('#EXTINF:200,Artist, Guest - Song\n03 - Artist - Song.flac');
        expect(m3u).not.toContain('Other');
    });

    test('M3U8 has target duration and end marker', () => {
        const m3u8 = generateM3U8(info, tracks, ['a.flac', 'b.flac']);
        expect(m3u8).toContain('#EXT-X-TARGETDURATION:200');
        expect(m3u8).toContain('#EXTINF:61.000,');
        expect(m3u8.endsWith('#EXT-X-ENDLIST\n')).toBe(true);
    });

    test('CUE has one FILE per track', () => {
        const cue = generateCUE(info, tracks, ['Disc 1/a.flac', 'Disc 1/b.m4a']);
        expect(cue).toContain('FILE "Disc 1/a.flac" FLAC\n  TRACK 03 AUDIO');
        expect(cue).toContain('FILE "Disc 1/b.m4a" M4A\n  TRACK 04 AUDIO');
    });
});
