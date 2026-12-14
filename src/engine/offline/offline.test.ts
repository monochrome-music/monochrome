import { describe, expect, test } from 'vitest';
import type { Track } from '@/engine/types';
import { formatBytes } from '@/lib/format';
import {
    canSaveOffline,
    coverFileOf,
    fileBase,
    hash,
    isCollectionSaved,
    newestFirst,
    restoreIndex,
    totalSize,
    type OfflineEntry,
} from './model';

const track = (overrides: Partial<Track> = {}): Track => ({
    kind: 'track',
    id: '1',
    title: 'Song',
    version: null,
    duration: 200,
    explicit: false,
    isrc: null,
    artist: { id: 'a', name: 'Artist' },
    artists: [{ id: 'a', name: 'Artist' }],
    album: null,
    trackNumber: 1,
    discNumber: 1,
    unavailable: false,
    audioQuality: 'LOSSLESS',
    recordingId: null,
    copyrights: [],
    source: { type: 'catalog' },
    ...overrides,
});

const entry = (key: string, overrides: Partial<OfflineEntry> = {}): OfflineEntry => ({
    key,
    file: `${key}.flac`,
    size: 0,
    quality: 'LOSSLESS',
    addedAt: 0,
    track: track({ id: key }),
    ...overrides,
});

describe('offline file names', () => {
    test('hash is stable djb2 in base 36', () => {
        expect(hash('')).toBe((5381).toString(36));
        expect(hash('abc')).toBe(hash('abc'));
        expect(hash('abc')).not.toBe(hash('abd'));
    });

    test('fileBase sanitizes and keeps keys distinct', () => {
        expect(fileBase('12/34')).toBe(`12_34-${hash('12/34')}`);
        expect(fileBase('12/34')).not.toBe(fileBase('12_34'));
        expect(fileBase('x'.repeat(200)).startsWith(`${'x'.repeat(80)}-`)).toBe(true);
    });

    test('coverFileOf hashes the cover id', () => {
        expect(coverFileOf('cover')).toBe(`cover-${hash('cover')}.img`);
    });
});

describe('canSaveOffline', () => {
    test('only allows available catalog tracks', () => {
        expect(canSaveOffline(track())).toBe(true);
        expect(canSaveOffline(track({ unavailable: true }))).toBe(false);
        expect(
            canSaveOffline(
                track({
                    source: { type: 'podcast', audioUrl: 'u', mimeType: 'audio/mpeg', feedId: 'f', publishedAt: 0 },
                })
            )
        ).toBe(false);
    });
});

describe('isCollectionSaved', () => {
    test('requires a non-empty fully saved collection', () => {
        const saved = new Set(['a', 'b']);
        expect(isCollectionSaved(undefined, saved)).toBe(false);
        expect(isCollectionSaved([], saved)).toBe(false);
        expect(isCollectionSaved(['a', 'b'], saved)).toBe(true);
        expect(isCollectionSaved(['a', 'c'], saved)).toBe(false);
    });
});

describe('restoreIndex', () => {
    test('upgrades entries written by the v1 desktop app', () => {
        const legacy = {
            key: '123456',
            file: 'v1.flac',
            size: 1,
            quality: 'LOSSLESS',
            addedAt: 5,
            ext: 'flac',
            track: { id: 123456, title: 'Old Song', duration: 180, artist: { id: 9, name: 'Old Artist' } },
        };
        const restored = restoreIndex(
            { version: 1, tracks: [legacy as unknown as OfflineEntry], collections: {} },
            new Map([['v1.flac', 42]])
        );
        expect(restored.dirty).toBe(true);
        expect(restored.entries).toHaveLength(1);
        const entry = restored.entries[0]!;
        expect(entry.size).toBe(42);
        expect(entry.track).toMatchObject({
            kind: 'track',
            id: '123456',
            title: 'Old Song',
            source: { type: 'catalog' },
        });
        expect(canSaveOffline(entry.track)).toBe(true);
    });

    test('drops missing files, refreshes sizes and finds orphans', () => {
        const sizes = new Map([
            ['a.flac', 10],
            ['cover-a.img', 2],
            ['stray.flac', 5],
        ]);
        const restored = restoreIndex(
            {
                version: 1,
                tracks: [
                    entry('a', { cover: 'c', coverFile: 'cover-a.img' }),
                    entry('b'),
                    entry('d', { file: 'a.flac', coverFile: 'gone.img' }),
                ],
                collections: { 'album:1': ['a', 'b'] },
            },
            sizes
        );
        expect(restored.dirty).toBe(true);
        expect(restored.entries.map((item) => [item.key, item.size, item.coverFile])).toEqual([
            ['a', 10, 'cover-a.img'],
            ['d', 10, undefined],
        ]);
        expect(restored.collections).toEqual([['album:1', ['a', 'b']]]);
        expect(restored.orphans).toEqual(['stray.flac']);
    });

    test('treats a missing index as empty', () => {
        expect(restoreIndex(null, new Map([['x.flac', 1]]))).toEqual({
            entries: [],
            collections: [],
            orphans: ['x.flac'],
            dirty: false,
        });
    });
});

describe('offline listing', () => {
    test('sorts newest first and sums sizes', () => {
        const entries = [entry('a', { addedAt: 1, size: 1024 }), entry('b', { addedAt: 2, size: 2048 })];
        expect(newestFirst(entries).map((item) => item.id)).toEqual(['b', 'a']);
        expect(totalSize(entries)).toBe(3072);
    });

    test('formatBytes scales units', () => {
        expect(formatBytes(2048)).toBe('2 KB');
        expect(formatBytes(1.5 * 1024 ** 2)).toBe('1.5 MB');
        expect(formatBytes(2 * 1024 ** 3)).toBe('2.00 GB');
    });
});
