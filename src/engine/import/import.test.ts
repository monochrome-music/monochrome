import { describe, expect, test } from 'vitest';
import { ApiError } from '../api/errors';
import type { Album, Artist, Track } from '../types';
import { getFavorites } from '../storage/favorites';
import { closeDatabase, setDatabaseName } from '../storage/idb';
import { readCsvDocument } from './csv';
import { importCsv, isLibraryImport } from './csv-import';
import { parseJspf, parseM3u, parseXmlPlaylist, parseXspf } from './formats';
import { importToLibrary, importToLiked } from './library';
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
        albumTracks: async () => [],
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

    test('the album in the file beats a compilation with the same ISRC', () => {
        const on = (
            id: string,
            title: string,
            isrc: string,
            albumTitle: string,
            extra: Partial<Track> = {}
        ): Track => ({
            ...track(id, title, 'Skillet', isrc),
            album: { id: `al-${id}`, title: albumTitle } as Track['album'],
            ...extra,
        });
        const query = { title: 'Monster', artist: 'Skillet', album: 'Awake', isrc: 'USAT20901851' };
        const compilation = on('1', 'Monster', 'USAT20901851', 'Rock On!: 00s');
        const deluxe = on('2', 'Monster', 'USAT20901900', 'Awake (Deluxe Edition)');
        const original = on('3', 'Monster', 'USAT20901900', 'Awake');
        const remixed = on('4', 'Monster', 'USAT20901900', 'Awake and Remixed');
        const live = on('5', 'Monster', 'USAT20901900', 'Awake', { version: 'Live' });
        expect(findBestMatch([compilation, remixed, live, deluxe, original], query)).toBe(original);
        expect(findBestMatch([compilation, remixed, live, deluxe], query)).toBe(deluxe);
        expect(findBestMatch([remixed, live, compilation], query)).toBe(compilation);
        expect(findBestMatch([compilation, original], { ...query, album: '' })).toBe(compilation);
        const other = on('6', 'Hero', 'USAT20901852', 'Awake');
        expect(findBestMatch([other, compilation], query)).toBe(compilation);
        const single = on('9', 'Monster (Single Version)', 'USAT20901851', 'Awake');
        expect(findBestMatch([compilation, single], query)).toBe(single);
        const symbol = on('7', 'Monster', 'X', '÷ (Deluxe)');
        const wrong = on('8', 'Monster', 'X', 'Comatose (Deluxe)');
        expect(findBestMatch([wrong, symbol], { ...query, album: '÷ (Deluxe)' })).toBe(symbol);
        const dirty = { ...compilation, explicit: true };
        expect(findBestMatch([original, dirty], query)).toBe(dirty);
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
            { search, retryDelayMs: 0, strictArtistMatch: true }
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

    test('searches one artist at a time and without edit suffixes', async () => {
        const songs: Record<string, Track> = {
            '"Sixteen Candles" The Crests': track('1', 'Sixteen Candles', 'The Crests'),
            'Love Hurts Nazareth': track('2', 'Love Hurts', 'Nazareth'),
        };
        const queries: string[] = [];
        const result = await importCsv(
            'Track Name,Artist Name(s)\nSixteen Candles,Johnny Maestro;The Crests\nLove Hurts - Single Edit,Nazareth',
            {
                search: {
                    tracks: async (query) => {
                        queries.push(query);
                        return songs[query] ? [songs[query]] : [];
                    },
                    albums: async () => [],
                    artists: async () => [],
                    albumTracks: async () => [],
                },
            }
        );
        expect(result.tracks.map(({ id }) => id)).toEqual(['1', '2']);
        expect(queries.some((query) => query.includes(';'))).toBe(false);
    });

    test('batches only flagged favorites and keeps valid tracks when a row fails', async () => {
        await setDatabaseName(`csv-${crypto.randomUUID()}`);
        try {
            const good = track('1', 'First', 'Artist');
            const bad = { ...track('2', 'Second', 'Artist'), artists: null } as unknown as Track;
            const result = await importCsv('Type,Track Name,Artist\nFavorite Track,First,Artist', {
                search: fakeSearch([good]),
                retryDelayMs: 0,
            });
            result.tracks = [good, good, bad, track('3', 'Third', 'Artist')];
            result.favorites.track.add('2');
            const tally = await importToLibrary(result);
            expect(tally).toMatchObject({ tracks: 1, failed: 1 });
            expect((await getFavorites('track')).map((item) => item.id)).toEqual(['1']);
        } finally {
            await closeDatabase();
        }
    });

    test('likes imported songs in file order and skips ones already liked', async () => {
        await setDatabaseName(`liked-${crypto.randomUUID()}`);
        try {
            const songs = ['1', '2', '3'].map((id) => track(id, `Song ${id}`, 'Artist'));
            expect(await importToLiked(songs)).toEqual({ added: 3, failed: 0 });
            expect((await getFavorites('track')).map((item) => item.id)).toEqual(['1', '2', '3']);
            expect(await importToLiked(songs)).toEqual({ added: 0, failed: 0 });
        } finally {
            await closeDatabase();
        }
    });
});

describe('large CSV imports', () => {
    const PLAYLISTS = 172;
    const ROWS = 13_000;
    const UNIQUE = 9000;
    const HEADER = '\uFEFFTrack name,Artist name,Album,Playlist name,Type,ISRC\r\n';
    const rows = Array.from({ length: ROWS }, (_, i) => {
        const song = i % UNIQUE;
        return `"Song ${song}","Artist ${song}","Album ${song}","List ${i % PLAYLISTS}",Playlist,`;
    }).join('\r\n');

    const catalog = (fail: (query: string, call: number) => Error | null = () => null) => {
        const stats = { calls: 0, active: 0, peak: 0 };
        const search: ImportSearch = {
            tracks: async (query) => {
                const call = ++stats.calls;
                stats.peak = Math.max(stats.peak, ++stats.active);
                await Promise.resolve();
                stats.active--;
                const error = fail(query, call);
                if (error) throw error;
                const song = /Song (\d+)/.exec(query)?.[1] ?? '';
                return [track(song, `Song ${song}`, `Artist ${song}`)];
            },
            albums: async () => [],
            artists: async () => [],
            albumTracks: async () => [],
        };
        return { search, stats };
    };

    test('looks up each unique song once, in parallel, and keeps playlist order', async () => {
        const { search, stats } = catalog();
        const result = await importCsv(HEADER + rows, { search, retryDelayMs: 0, strictArtistMatch: true });
        expect(result.tracks).toHaveLength(ROWS);
        expect(result.playlists.size).toBe(PLAYLISTS);
        expect(stats.calls).toBe(UNIQUE);
        expect(stats.peak).toBe(8);
        expect(
            result.playlists
                .get('List 3')
                ?.slice(0, 3)
                .map((t) => t.id)
        ).toEqual(['3', '175', '347']);
    });

    test('rides out rate limits and reports lookups that keep failing', async () => {
        const { search } = catalog((query, call) => {
            if (query.includes('"Song 5"')) return new ApiError('down', 503, '');
            return call % 7 === 0 ? new ApiError('slow down', 429, '') : null;
        });
        const result = await importCsv(HEADER + rows.split('\r\n').slice(0, 300).join('\r\n'), {
            search,
            retryDelayMs: 0,
        });
        expect(result.failed).toBe(1);
        expect(result.missingItems.map((item) => item.title)).toEqual(['Song 5']);
        expect(result.tracks).toHaveLength(299);
    });

    test('gives up with the real error when the catalog is unreachable', async () => {
        const { search, stats } = catalog(() => new TypeError('Failed to fetch'));
        await expect(importCsv(HEADER + rows, { search, retryDelayMs: 0 })).rejects.toThrow('Failed to fetch');
        expect(stats.calls).toBeLessThan(400);
    });

    test('explains unusable files instead of doing nothing', async () => {
        await expect(importCsv('Titel,Interpret\nA,B')).rejects.toThrow(/Titel, Interpret/);
        await expect(importCsv('')).rejects.toThrow();
        await expect(importCsv('title,artist')).rejects.toThrow();
    });

    test('reads semicolon and tab separated files', () => {
        for (const text of ['sep=;\ntitle;artist\n"A;1";B', 'title\tartist\nA;1\tB']) {
            expect(readCsvDocument(text).items[0]).toMatchObject({ title: 'A;1', artist: 'B' });
        }
    });

    test('picks the explicit edition when the file does not say', () => {
        const clean = track('1', 'HUMBLE.', 'Kendrick Lamar');
        const dirty = { ...track('2', 'HUMBLE.', 'Kendrick Lamar'), explicit: true };
        const query = { title: 'HUMBLE.', artist: 'Kendrick Lamar' };
        expect(findBestMatch([clean, dirty], query)).toBe(dirty);
        expect(findBestMatch([clean, dirty], { ...query, explicit: false })).toBe(clean);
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
        const result = await importPlaylistFile('m3u', '#EXTINF:1,Lonely\na.mp3', { search, retryDelayMs: 0 });
        expect(result.tracks.map((t) => t.id)).toEqual(['9']);
        expect(search.queries).toEqual(['Lonely']);
        const empty = await importPlaylistFile('xspf', '<playlist><track><title>A</title></track></playlist>', {
            search,
            retryDelayMs: 0,
        });
        expect(empty).toEqual({ tracks: [], missingTracks: [], failed: 0 });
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

describe('songs that title search misses', () => {
    const on = (t: Track, id: string, title: string): Track => ({ ...t, album: { ...album, id, title } });
    const film = 'Goblet of Fire (Original Motion Picture Soundtrack)';
    const cover = on(track('cover', 'Potter Waltz', 'Global Stage Orchestra', 'NLEM80819283'), 'c', 'Movie Music');
    const real = on(track('real', 'Potter Waltz', 'Patrick Doyle', 'USWB10504709'), 'f', film);
    const russian = track('ru', 'Погасли свечи', 'Timur Mucuraev', 'GBLPF0098506');
    const csv = (row: string) => `Track Name,Album Name,Artist Name(s),ISRC\n${row}`;
    const search = (over: Partial<ImportSearch>): ImportSearch => ({
        ...fakeSearch([]),
        albums: async () => [],
        ...over,
    });

    test('looks inside the named album before settling for a cover', async () => {
        const result = await importCsv(csv(`Potter Waltz,${film},Patrick Doyle,USWB10504709`), {
            search: search({
                tracks: async (q) => (q.includes('Potter') ? [cover] : []),
                albums: async () => [
                    { ...album, id: 'other', title: film, artist: { id: 'x', name: 'Someone' } },
                    { ...album, id: 'f', title: film, artist: { id: 'p', name: 'Patrick Doyle' } },
                ],
                albumTracks: async (id) => (id === 'f' ? [real] : []),
            }),
        });
        expect(result.tracks).toEqual([real]);
    });

    test('finds a recording whose title is in another language', async () => {
        const result = await importCsv(csv('Extinguished Candle,Doomsday,Timur Mutsurayev,GBLPF0098506'), {
            search: search({ tracks: async (q) => (q === 'GBLPF0098506' ? [cover, russian] : []) }),
        });
        expect(result.tracks).toEqual([russian]);
    });

    test('keeps the first match when the album cannot be opened', async () => {
        const elsewhere = on(track('e', 'Potter Waltz', 'Patrick Doyle'), 'h', 'Hits');
        const result = await importCsv(csv(`Potter Waltz,${film},Patrick Doyle,`), {
            search: search({
                tracks: async () => [elsewhere],
                albums: async () => {
                    throw new Error('gone');
                },
            }),
        });
        expect(result.tracks).toEqual([elsewhere]);
    });
});
