import { describe, expect, it } from 'vitest';
import type { TrackerArtist } from '../tracker-types';
import { matchTrackerArtist, parseTrackerTrackId } from './unreleased';

const artist = (name: string): TrackerArtist => ({
    name,
    sheetId: name,
    credit: '',
    linksWork: true,
    updated: false,
    best: false,
    image: '',
});

const artists = [artist('Kanye West'), artist('Playboi Carti'), artist('JUICE WRLD')];

describe('matchTrackerArtist', () => {
    it('matches names exactly, ignoring case', () => {
        expect(matchTrackerArtist(artists, 'juice wrld')?.name).toBe('JUICE WRLD');
    });

    it('falls back to a fuzzy match on letters and digits', () => {
        expect(matchTrackerArtist(artists, 'Kanye')?.name).toBe('Kanye West');
        expect(matchTrackerArtist(artists, 'Playboi Carti & Friends')?.name).toBe('Playboi Carti');
        expect(matchTrackerArtist(artists, 'Playboi-Carti')?.name).toBe('Playboi Carti');
    });

    it('returns null for unknown or empty names', () => {
        expect(matchTrackerArtist(artists, 'Nobody')).toBeNull();
        expect(matchTrackerArtist(artists, '')).toBeNull();
        expect(matchTrackerArtist(artists, '!!!')).toBeNull();
    });
});

describe('parseTrackerTrackId', () => {
    it('splits sheet, era and index even when the sheet id has dashes', () => {
        expect(parseTrackerTrackId('tracker-ab-c_D-My Era - Deluxe-12', ['ab', 'ab-c_D'])).toEqual({
            sheetId: 'ab-c_D',
            era: 'My Era - Deluxe',
            index: 12,
        });
    });

    it('rejects ids that are not tracker ids or name unknown sheets', () => {
        expect(parseTrackerTrackId('123', ['ab'])).toBeNull();
        expect(parseTrackerTrackId('tracker-zz-Era-1', ['ab'])).toBeNull();
    });
});
