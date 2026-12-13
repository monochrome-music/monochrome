import { describe, expect, test } from 'vitest';
import type { Album, Artist, Track } from '../types';
import { readCsvDocument } from './csv';
import { importCsv, isLibraryImport } from './csv-import';
import { parseJspf, parseM3u, parseXmlPlaylist, parseXspf } from './formats';
import { findBestMatch, stringSimilarity } from './match';
import { missingTracksCsv, missingTracksFilename, missingTracksText } from './missing';
import { importPlaylistFile } from './playlist';
import type { ImportSearch } from './search';

const track = (id: string, title: string, artist: string, isrc: string | null = null): Track => ({
    kind: 'track',
    id,
    title,
    version: null,
    duration: 200,
    explicit: false,
    isrc,
    artist: { id: artist, name: artist },
    artists: [{ id: artist, name: artist }],
    album: null,
    trackNumber: 1,
    discNumber: 1,
    unavailable: false,
    audioQuality: 'LOSSLESS',
    recordingId: null,
    copyrights: [],
    source: { type: 'catalog' },
});

const album = { kind: 'album', id: 'al1', title: 'Discovery' } as Album;
const artist = { kind: 'artist', id: 'ar1', name: 'Daft Punk' } as Artist;

const fakeSearch = (tracks: Track[]): ImportSearch & { queries: string[] } => {
    const queries: string[] = [];
    return {
        queries,
        tracks: async (q) => {
            queries.push(q);
            return tracks;
        },
        albums: async () => [album],
        artists: async () => [artist],
    };
};

describe('matching', () => {
    test('similarity tiers', () => {
        expect(stringSimilarity('One More Time', 'one more time!')).toBe(1);
        expect(stringSimilarity('One More Time (Radio Edit)', 'One More Time')).toBe(0.85);
        expect(stringSimilarity('', 'x')).toBe(0);
    });

    test('prefers ISRC, then scored title/artist, honoring strict artist', () => {
        const a = track('1', 'Around the World', 'Daft Punk');
        const b = track('2', 'Around the World', 'ATC', 'USABC1234567');
        expect(findBestMatch([a, b], { title: 'x', artist: 'y', isrc: 'us-abc-12-34567' })).toBe(b);
        expect(findBestMatch([b, a], { title: 'Around the World', artist: 'Daft Punk' })).toBe(a);
        expect(
            findBestMatch([b], { title: 'Around the World', artist: 'Daft Punk' }, { strictArtistMatch: true })
        ).toBe(null);
        expect(findBestMatch([a], { title: 'Something Else', artist: 'Daft Punk' })).toBeNull();
    });

    test('strict album matching skips tracks from other albums', () => {
        const single = {
            ...track('1', 'Digital Love', 'Daft Punk'),
            album: { id: 's', title: 'Digital Love' },
        } as Track;
        const query = { title: 'Digital Love', artist: 'Daft Punk', album: 'Discovery' };
        expect(findBestMatch([single], query)).toBe(single);
        expect(findBestMatch([single], query, { strictAlbumMatch: true })).toBeNull();
        expect(findBestMatch([single], { ...query, album: '' }, { strictAlbumMatch: true })).toBe(single);
    });

    test('keeps explicit versions for explicit rows and skips clean edits', () => {
        const clean = track('1', 'All Falls Down', 'Kanye West');
        const dirty = { ...track('2', 'All Falls Down', 'Kanye West'), explicit: true };
        const censored = { ...track('3', 'All Falls Down (Clean)', 'Kanye West'), explicit: true };
        const query = { title: 'All Falls Down', artist: 'Kanye West', explicit: true };
        expect(findBestMatch([clean, dirty], query)).toBe(dirty);
        expect(findBestMatch([censored], query)).toBeNull();
        expect(findBestMatch([clean], query)).toBe(clean);
    });
});

describe('CSV', () => {
    test('maps headers, detects format and item types', () => {
        const doc = readCsvDocument(
            '﻿Type,Track Name,Artist Name(s),Album,ISRC,Playlist Name\n' +
                'Favorite Track,"One More Time","Daft Punk",Discovery,FR123,Mix\n' +
                'Favorite Album,,Daft Punk,Discovery,,\n' +
                'Artist,,Daft Punk,,,\n' +
                ',,,,,\n'
        );
        expect(doc.format).toBe('library');
        expect(doc.items.map((i) => [i.type, i.favorite])).toEqual([
            ['track', true],
            ['album', true],
            ['artist', false],
        ]);
        expect(doc.items[0]).toMatchObject({ title: 'One More Time', isrc: 'FR123', playlistName: 'Mix' });
    });

    test('handles quoted commas and newlines and short input', () => {
        const doc = readCsvDocument('title,artist\n"Hello, ""World""","A\nB"');
        expect(doc.items[0]).toMatchObject({ title: 'Hello, "World"', artist: 'A\nB', type: 'track' });
        expect(readCsvDocument('title,artist').format).toBe('unknown');
        expect(readCsvDocument('artist\nDaft Punk').format).toBe('artists');
    });

    test('imports tracks, albums, artists and records misses', async () => {
        const search = fakeSearch([track('1', 'One More Time', 'Daft Punk')]);
        const result = await importCsv(
            'Type,Track Name,Artist,Album,Playlist Name\n' +
                'Favorite Track,One More Time,Daft Punk,,Mix\n' +
                'Track,Nope,Nobody,,\n' +
                'Album,,Daft Punk,Discovery,\n' +
                'Artist,,Daft Punk,,',
            { search, rowDelayMs: 0, strictArtistMatch: true }
        );
        expect(result.tracks.map((t) => t.id)).toEqual(['1']);
        expect([...result.favorites.track]).toEqual(['1']);
        expect(result.playlists.get('Mix')?.length).toBe(1);
        expect(result.albums).toEqual([album]);
        expect(result.artists).toEqual([artist]);
        expect(result.missingItems).toEqual([{ type: 'track', title: 'Nope', artist: 'Nobody', album: '', isrc: '' }]);
        expect(search.queries[0]).toBe('"One More Time" Daft Punk');
        expect(isLibraryImport(result)).toBe(true);
    });
});

describe('playlist formats', () => {
    test('JSPF', () => {
        expect(parseJspf('{"playlist":{"track":[{"title":"A","creator":"B","album":"C"}]}}')).toEqual([
            { title: 'A', artist: 'B', album: 'C' },
        ]);
        expect(() => parseJspf('{}')).toThrow(/JSPF/);
        expect(() => parseJspf('nope')).toThrow(/JSPF/);
    });

    test('XSPF and generic XML', () => {
        const xspf =
            '<playlist xmlns="http://xspf.org/ns/0/"><trackList><track><title>A</title><creator>B</creator></track></trackList></playlist>';
        expect(parseXspf(xspf)).toEqual([{ title: 'A', artist: 'B', album: '' }]);
        expect(
            parseXmlPlaylist('<list><song><name>A</name><performer>B</performer><album>C</album></song></list>')
        ).toEqual([{ title: 'A', artist: 'B', album: 'C' }]);
        expect(() => parseXspf('<!DOCTYPE x><playlist/>')).toThrow(/dangerous/);
    });

    test('M3U', () => {
        const m3u =
            '#EXTM3U\n#EXTINF:200,Daft Punk - One More Time - Edit\nfile.flac\n#EXTINF:100,Lonely\nb.mp3\n#EXTINF:1,Orphan';
        expect(parseM3u(m3u)).toEqual([
            { title: 'One More Time - Edit', artist: 'Daft Punk', album: '' },
            { title: 'Lonely', artist: '', album: '' },
        ]);
    });

    test('resolves entries with the first search hit; M3U allows missing artist', async () => {
        const search = fakeSearch([track('9', 'Lonely', 'X')]);
        const result = await importPlaylistFile('m3u', '#EXTINF:1,Lonely\na.mp3', { search, rowDelayMs: 0 });
        expect(result.tracks.map((t) => t.id)).toEqual(['9']);
        expect(search.queries).toEqual(['Lonely']);
        const empty = await importPlaylistFile('xspf', '<playlist><track><title>A</title></track></playlist>', {
            search,
            rowDelayMs: 0,
        });
        expect(empty).toEqual({ tracks: [], missingTracks: [] });
    });
});

describe('missing tracks', () => {
    const missing = [
        { title: 'Aerodynamic', artist: 'Daft Punk', album: 'Discovery' },
        { title: 'Say "Hi"', artist: '' },
    ];

    test('text lists artist - title under a header', () => {
        expect(missingTracksText('Mix', missing)).toBe(
            'Missing songs from Mix import:\n\nDaft Punk - Aerodynamic\nSay "Hi"'
        );
    });

    test('csv quotes and escapes every field', () => {
        expect(missingTracksCsv(missing)).toBe(
            'Artist,Title,Album\n"Daft Punk","Aerodynamic","Discovery"\n"","Say ""Hi""",""\n'
        );
    });

    test('filename is lowercased and safe', () => {
        expect(missingTracksFilename('My Mix #1')).toBe('my_mix__1_missing_tracks.csv');
    });
});
