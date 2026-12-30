import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { closeDatabase, setDatabaseName } from '../storage/idb';
import {
    addTracksToPlaylist,
    createPlaylist,
    getPlaylist,
    removeTrackFromPlaylist,
    unlinkPlaylist,
} from '../storage/playlists';
import type { Track } from '../types';
import { autoCheckLink, checkLink, importLink, markOf, type LinkedList } from './linked';
import type { ImportSearch } from './search';

const track = (title: string): Track => ({
    kind: 'track',
    id: `mono-${title}`,
    title,
    version: null,
    duration: 200,
    explicit: false,
    isrc: null,
    artist: { id: 'a', name: 'Band' },
    artists: [{ id: 'a', name: 'Band' }],
    album: null,
    trackNumber: 1,
    discNumber: 1,
    unavailable: false,
    audioQuality: 'LOSSLESS',
    recordingId: null,
    copyrights: [],
    source: { type: 'catalog' },
});

const catalog = new Set<string>();
const queries: string[] = [];
const search: ImportSearch = {
    tracks: async (query) => {
        queries.push(query);
        return [...catalog].filter((title) => query.includes(title)).map(track);
    },
    albums: async () => [],
    artists: async () => [],
    albumTracks: async () => [],
};

const listOf = (...titles: string[]): LinkedList => ({
    service: 'spotify',
    url: 'https://open.spotify.com/playlist/x',
    title: 'Road trip',
    partial: false,
    tracks: titles.map((title) => ({
        id: `sp-${title}`,
        title,
        artist: 'Band',
        album: '',
        isrc: '',
        explicit: null,
    })),
});

const options = (list: LinkedList) => ({ search, retryDelayMs: 1, read: async () => list });
const titles = async (id: string) => (await getPlaylist(id))?.tracks.map((item) => item.title);

const make = async (list: LinkedList) => {
    const { tracks, link, title } = await importLink(list.url, options(list));
    return (await createPlaylist(title, tracks, { link })).id;
};

beforeEach(() => {
    setDatabaseName(`linked-${Math.random()}`);
    catalog.clear();
    for (const title of ['Alpha', 'Bravo', 'Charlie']) catalog.add(title);
    queries.length = 0;
});

afterEach(async () => {
    vi.restoreAllMocks();
    await closeDatabase();
});

describe('playlist links', () => {
    test('imports the list and remembers what it matched', async () => {
        const list = listOf('Alpha', 'Zulu');
        const result = await importLink(list.url, options({ ...list, partial: true }));
        expect(result.tracks.map((item) => item.title)).toEqual(['Alpha']);
        expect(result.missing).toEqual([{ title: 'Zulu', artist: 'Band', album: '' }]);
        expect(result.link.seen).toBe(markOf({ id: 'sp-Alpha', title: '', artist: '' }));
        expect(result.link.missed).toBe(markOf({ id: 'sp-Zulu', title: '', artist: '' }));
        expect(result.partial).toEqual({ count: 2, service: 'Spotify' });
    });

    test('refuses an empty list', async () => {
        await expect(importLink('x', options(listOf()))).rejects.toThrow();
    });

    test('adds only new songs and leaves the rest of the playlist alone', async () => {
        const id = await make(listOf('Alpha', 'Bravo'));
        await addTracksToPlaylist(id, [track('Mine')]);
        await removeTrackFromPlaylist(id, 'mono-Alpha');
        const check = await checkLink(id, options(listOf('Alpha', 'Charlie')));
        expect(check.added).toBe(1);
        expect(await titles(id)).toEqual(['Bravo', 'Mine', 'Charlie']);
        expect((await checkLink(id, options(listOf('Alpha', 'Charlie')))).added).toBe(0);
    });

    test('only looks for missed songs again when asked', async () => {
        const id = await make(listOf('Alpha', 'Zulu'));
        catalog.add('Zulu');
        queries.length = 0;
        expect((await autoCheckLink(id, options(listOf('Alpha', 'Zulu')))).added).toBe(0);
        expect(queries).toEqual([]);
        expect((await checkLink(id, options(listOf('Alpha', 'Zulu')))).added).toBe(1);
        expect((await getPlaylist(id))?.link?.missed).toBe('');
    });

    test('reports a missing song once', async () => {
        const id = await make(listOf('Alpha', 'Zulu'));
        const check = await checkLink(id, options(listOf('Alpha', 'Zulu', 'Yankee')));
        expect(check.missing.map((item) => item.title)).toEqual(['Yankee']);
        expect((await checkLink(id, options(listOf('Alpha', 'Zulu', 'Yankee')))).missing).toEqual([]);
    });

    test('opening a playlist again soon does not check twice', async () => {
        const id = await make(listOf('Alpha'));
        const read = vi.fn(async () => listOf('Alpha', 'Bravo'));
        await autoCheckLink(id, { ...options(listOf()), read });
        await autoCheckLink(id, { ...options(listOf()), read });
        expect(read).toHaveBeenCalledTimes(1);
        expect(await titles(id)).toEqual(['Alpha', 'Bravo']);
    });

    test('does not count a song that is already there', async () => {
        const id = await make(listOf('Alpha'));
        await addTracksToPlaylist(id, [track('Bravo')]);
        expect((await checkLink(id, options(listOf('Alpha', 'Bravo')))).added).toBe(0);
        expect(await titles(id)).toEqual(['Alpha', 'Bravo']);
    });

    test('stops after unlinking, even in the middle of a check', async () => {
        const id = await make(listOf('Alpha'));
        const read = async () => {
            const list = listOf('Alpha', 'Bravo');
            await unlinkPlaylist(id);
            return list;
        };
        expect((await checkLink(id, { ...options(listOf()), read })).added).toBe(0);
        expect(await titles(id)).toEqual(['Alpha']);
        expect((await getPlaylist(id))?.link).toBeUndefined();
    });
});
