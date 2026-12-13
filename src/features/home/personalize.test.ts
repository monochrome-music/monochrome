import { describe, expect, test } from 'vitest';
import { normalizeAlbum, normalizeTrack } from '@/engine/api/normalize';
import { buildSeeds, unknownTracks, unownedAlbums, type UserLibrary } from './personalize';

const track = (id: string, releaseId = 'r') => normalizeTrack({ trackId: id, title: id, releaseId });

const library = (overrides: Partial<UserLibrary> = {}): UserLibrary => ({
    playlistTracks: [],
    favoriteTracks: [],
    history: [],
    favoriteAlbumIds: new Set(),
    favoriteArtistIds: new Set(),
    ...overrides,
});

describe('home personalization', () => {
    test('seeds are unique and capped per source', () => {
        const many = Array.from({ length: 30 }, (_, i) => track(`p${i}`));
        const seeds = buildSeeds(library({ playlistTracks: many, favoriteTracks: [many[0]!], history: [track('h')] }));
        expect(new Set(seeds.map((seed) => seed.id)).size).toBe(seeds.length);
        expect(seeds.filter((seed) => seed.id.startsWith('p')).length).toBeLessThanOrEqual(21);
        expect(seeds.some((seed) => seed.id === 'h')).toBe(true);
    });

    test('drops tracks the user already knows', () => {
        const lib = library({ favoriteTracks: [track('a')], history: [track('b')] });
        expect(unknownTracks([track('a'), track('b'), track('c')], lib).map((item) => item.id)).toEqual(['c']);
    });

    test('drops favorited albums and albums the user mostly owns', () => {
        const album = (id: string, numberOfTracks: number) =>
            normalizeAlbum({ releaseId: id, title: id, trackCount: numberOfTracks });
        const lib = library({
            favoriteTracks: [track('1', 'mostly'), track('2', 'mostly'), track('3', 'some')],
            favoriteAlbumIds: new Set(['fav']),
        });
        const kept = unownedAlbums([album('mostly', 3), album('some', 4), album('fav', 10), album('new', 8)], lib);
        expect(kept.map((item) => item.id)).toEqual(['some', 'new']);
    });
});
