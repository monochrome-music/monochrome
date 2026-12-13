import { describe, expect, test } from 'vitest';
import { librarySummary } from './runImport';

const tally = (added: number) => ({ added, failed: 0 });

describe('librarySummary', () => {
    test('lists only non-zero counts and missing items', () => {
        const added = {
            tracks: tally(3),
            albums: tally(0),
            artists: tally(2),
            playlists: { created: 1, tracksAdded: 4, failed: 0 },
        };
        expect(librarySummary(added, 2)).toBe(
            'Imported to library: 3 tracks, 2 artists, 1 playlists. 2 items could not be found.'
        );
    });

    test('handles an empty import', () => {
        const added = {
            tracks: tally(0),
            albums: tally(0),
            artists: tally(0),
            playlists: { created: 0, tracksAdded: 0, failed: 0 },
        };
        expect(librarySummary(added, 0)).toBe('Imported to library: nothing new.');
    });
});
