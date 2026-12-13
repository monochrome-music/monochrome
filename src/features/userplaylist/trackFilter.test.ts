import { describe, expect, it } from 'vitest';
import type { Track } from '@/engine/types';
import { filterTracksByQuery } from './trackFilter';

const track = (id: string, title: string, artist: string, album: string | null): Track =>
    ({
        id,
        title,
        artist: { id: `a-${id}`, name: artist },
        album: album ? { id: `al-${id}`, title: album } : null,
    }) as Track;

const tracks = [track('1', 'Blue Monday', 'New Order', 'Power'), track('2', 'Halo', 'Depeche Mode', null)];

describe('filterTracksByQuery', () => {
    it('returns the same list for a blank query', () => {
        expect(filterTracksByQuery(tracks, '  ')).toBe(tracks);
    });

    it('matches title, artist and album case-insensitively', () => {
        expect(filterTracksByQuery(tracks, 'MONDAY').map((t) => t.id)).toEqual(['1']);
        expect(filterTracksByQuery(tracks, 'depeche').map((t) => t.id)).toEqual(['2']);
        expect(filterTracksByQuery(tracks, 'power').map((t) => t.id)).toEqual(['1']);
        expect(filterTracksByQuery(tracks, 'zzz')).toEqual([]);
    });
});
