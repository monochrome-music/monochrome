import { describe, expect, test } from 'vitest';
import { librarySummary } from './runImport';

describe('librarySummary', () => {
    test('lists only non-zero counts and missing items', () => {
        const added = {
            tracks: 3,
            albums: 0,
            artists: 2,
            playlists: 1,
        };
        expect(librarySummary(added, 2)).toBe(
            'Imported to library: 3 tracks, 2 artists, 1 playlist. 2 items could not be found.'
        );
    });

    test('handles an empty import', () => {
        const added = {
            tracks: 0,
            albums: 0,
            artists: 0,
            playlists: 0,
        };
        expect(librarySummary(added, 0)).toBe('Imported to library: nothing new.');
    });
});
