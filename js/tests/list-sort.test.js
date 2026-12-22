import { describe, expect, test } from 'vitest';
import {
    countActiveFilters,
    filterItems,
    getFilterFields,
    getSortFields,
    sortItems,
    startsDescending,
} from '../listSort.js';

const TRACKS = [
    {
        title: 'Track 10',
        artist: { name: 'Zed' },
        album: { title: 'B', releaseDate: '1999-05-01' },
        bpm: 128,
        key: 'Am',
    },
    { title: 'track 2', artist: { name: 'Ann' }, album: { title: 'A', releaseDate: '2020' }, bpm: 90, key: '8B' },
    { title: 'Élan', artist: { name: 'Ben' }, album: { title: 'C' }, duration: 200 },
    { title: 'Drift', artist: { name: 'Ann' }, album: { title: 'A' }, bpm: 90.5, key: 'CSharp', keyScale: 'MINOR' },
];
const titles = (items) => items.map(({ title }) => title);

describe('sorting', () => {
    test('orders titles by letter and number, whatever their case or accent', () => {
        expect(titles(sortItems(TRACKS, 'title'))).toEqual(['Drift', 'Élan', 'track 2', 'Track 10']);
        expect(titles(sortItems(TRACKS, 'title', true))).toEqual(['Track 10', 'track 2', 'Élan', 'Drift']);
    });

    test('keeps songs without a value at the end in both directions', () => {
        expect(titles(sortItems(TRACKS, 'bpm'))).toEqual(['track 2', 'Drift', 'Track 10', 'Élan']);
        expect(titles(sortItems(TRACKS, 'bpm', true))).toEqual(['Track 10', 'Drift', 'track 2', 'Élan']);
    });

    test('orders keys by note across notations', () => {
        expect(titles(sortItems(TRACKS, 'key'))).toEqual(['track 2', 'Drift', 'Track 10', 'Élan']);
    });

    test('keeps equal songs in their first order and leaves the list itself alone', () => {
        const before = titles(TRACKS);
        expect(titles(sortItems(TRACKS, 'artist')).slice(0, 2)).toEqual(['track 2', 'Drift']);
        expect(titles(sortItems(TRACKS, 'order', true))).toEqual([...before].reverse());
        expect(titles(TRACKS)).toEqual(before);
    });

    test('offers only fields that some item has, and starts dates with the newest', () => {
        const ids = getSortFields(TRACKS).map(({ id }) => id);
        expect(ids).toEqual(['title', 'artist', 'album', 'year', 'duration', 'bpm', 'key']);
        expect(getSortFields([{ name: 'Band' }]).map(({ id }) => id)).toEqual(['title']);
        expect(startsDescending('year')).toBe(true);
        expect(startsDescending('title')).toBe(false);
    });
});

describe('filtering', () => {
    test('finds words in any order over title, artist, and album', () => {
        expect(titles(filterItems(TRACKS, { query: ' ann  DRIFT ' }))).toEqual(['Drift']);
        expect(filterItems(TRACKS, { query: 'ann zed' })).toEqual([]);
        expect(filterItems(TRACKS, { query: '  ' })).toHaveLength(4);
    });

    test('combines a key with a tempo range and leaves out songs without a tempo', () => {
        expect(titles(filterItems(TRACKS, { filters: { bpm: { min: 90, max: 100 } } }))).toEqual(['track 2', 'Drift']);
        expect(titles(filterItems(TRACKS, { filters: { bpm: { min: 90 }, key: 'A Minor (8A)' } }))).toEqual([
            'Track 10',
        ]);
        expect(filterItems(TRACKS, { filters: { bpm: { min: null, max: null }, key: '' } })).toHaveLength(4);
    });

    test('offers only filters that split the list', () => {
        const fields = getFilterFields(TRACKS);
        expect(fields.map(({ id }) => id)).toEqual(['key', 'bpm', 'year']);
        expect(fields.find(({ id }) => id === 'bpm')).toMatchObject({ min: 90, max: 128 });
        expect(fields.find(({ id }) => id === 'key').values).toHaveLength(3);
        expect(getFilterFields([{ name: 'Band' }])).toEqual([]);
    });

    test('counts a range as one filter', () => {
        expect(countActiveFilters({ bpm: { min: 90, max: 100 }, key: '', genre: 'Jazz' })).toBe(2);
    });
});
