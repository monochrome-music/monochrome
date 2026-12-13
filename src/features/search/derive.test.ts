import { describe, expect, test } from 'vitest';
import { normalizeTrack } from '@/engine/api/normalize';
import { albumsFromTracks, artistsFromTracks } from './derive';

const track = (id: string, albumId: string, artists: string[]) =>
    normalizeTrack({
        id,
        title: `Track ${id}`,
        artists: artists.map((name) => ({ id: name, name })),
        releaseId: albumId,
        albumTitle: `Album ${albumId}`,
    });

describe('search derivation', () => {
    test('collects unique artists across all credited artists', () => {
        const tracks = [track('1', 'a', ['x', 'y']), track('2', 'a', ['y', 'z'])];
        expect(artistsFromTracks(tracks).map((artist) => artist.id)).toEqual(['x', 'y', 'z']);
    });

    test('collects unique albums credited to the first track artist', () => {
        const albums = albumsFromTracks([track('1', 'a', ['x']), track('2', 'a', ['y']), track('3', 'b', ['z'])]);
        expect(albums.map((album) => [album.id, album.artist.id])).toEqual([
            ['a', 'x'],
            ['b', 'z'],
        ]);
    });
});
