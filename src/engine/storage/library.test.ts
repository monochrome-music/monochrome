import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Album, Track } from '../types';
import { onLibraryChange } from './events';
import { addFavorites, getFavorites, isFavorite, toggleFavorite } from './favorites';
import { addToHistory, getHistory } from './history';
import { closeDatabase, openDatabase, putOne, request, setDatabaseName } from './idb';
import { getPinned, togglePinned } from './pinned';
import {
    addTracksToPlaylist,
    createPlaylist,
    deletePlaylist,
    getPlaylist,
    getPlaylists,
    removeTrackFromPlaylist,
} from './playlists';
import * as wire from './wire';

const NAME = 'TestMonochromeDB';

const track = (id: string): Track => ({
    kind: 'track',
    id,
    title: `Track ${id}`,
    version: null,
    duration: 120,
    explicit: false,
    isrc: null,
    artist: { id: 'a', name: 'Artist' },
    artists: [{ id: 'a', name: 'Artist' }],
    album: { id: 'al', title: 'Album', cover: null, releaseDate: null, label: null, copyright: null },
    trackNumber: 1,
    discNumber: 1,
    unavailable: false,
    audioQuality: 'LOSSLESS',
    recordingId: null,
    copyrights: [],
    source: { type: 'catalog' },
});

const album = (id: string): Album => ({
    kind: 'album',
    id,
    title: `Album ${id}`,
    artist: { id: 'a', name: 'Artist' },
    artists: [{ id: 'a', name: 'Artist' }],
    cover: null,
    explicit: false,
    releaseDate: null,
    numberOfTracks: 1,
    type: 'ALBUM',
    upc: null,
    label: null,
    copyright: null,
    copyrights: [],
    description: null,
});

const deleteDatabase = () =>
    new Promise<void>((resolve, reject) => {
        const req = indexedDB.deleteDatabase(NAME);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    });

beforeEach(async () => {
    await setDatabaseName(NAME);
});

afterEach(async () => {
    await closeDatabase();
    await deleteDatabase();
});

describe('library database', () => {
    test('creates the object stores', async () => {
        const db = await openDatabase();
        for (const store of ['favorites_tracks', 'history_tracks', 'user_playlists', 'user_folders', 'pinned_items']) {
            expect(db.objectStoreNames.contains(store)).toBe(true);
        }
    });

    test('toggles favorites', async () => {
        expect(await toggleFavorite('track', track('t1'))).toBe(true);
        expect(await isFavorite('track', 't1')).toBe(true);
        expect((await getFavorites('track')).map((t) => t.id)).toEqual(['t1']);
        expect(await toggleFavorite('track', track('t1'))).toBe(false);
        expect(await isFavorite('track', 't1')).toBe(false);
    });

    test('batches likes in one transaction and skips duplicates and imported numeric IDs', async () => {
        const db = await openDatabase();
        const store = db.transaction('favorites_tracks', 'readwrite').objectStore('favorites_tracks');
        await request(store.put({ id: 7, title: 'Imported', addedAt: 1 }));
        const transaction = vi.spyOn(db, 'transaction');
        const listener = vi.fn();
        const off = onLibraryChange(listener);
        try {
            const tracks = Array.from({ length: 500 }, (_, i) => track(String(i)));
            const added = await addFavorites('track', [...tracks, track('8')]);
            expect(added).toHaveLength(499);
            expect(transaction).toHaveBeenCalledTimes(1);
            expect(await addFavorites('track', tracks)).toHaveLength(0);
            expect(listener).toHaveBeenCalledExactlyOnceWith({
                type: 'favorite',
                kind: 'track',
                updates: added.map((item) => ({ id: item.id, item })),
            });
            const all = await getFavorites('track');
            expect(all).toHaveLength(500);
            expect(all.at(-1)).toMatchObject({ title: 'Imported', addedAt: 1 });
        } finally {
            transaction.mockRestore();
            off();
        }
    });

    test('history moves replays to the top', async () => {
        await addToHistory(track('t1'));
        await addToHistory(track('t2'));
        await addToHistory(track('t1'));
        expect((await getHistory()).map((entry) => entry.track.id)).toEqual(['t1', 't2']);
    });

    test('upgrades existing history and finds both legacy and current track IDs', async () => {
        const old = indexedDB.open(NAME, 11);
        const future = Date.now() + 60000;
        old.onupgradeneeded = () => {
            const store = old.result.createObjectStore('history_tracks', { keyPath: 'timestamp' });
            store.put({ id: '007', timestamp: future - 2 });
            store.put({ id: 7, timestamp: future - 1 });
            store.put({ id: '7', timestamp: future });
        };
        (await request(old)).close();
        const entry = await addToHistory(track('7'));
        expect(entry.timestamp).toBe(future + 1);
        expect((await getHistory()).map((row) => row.track.id)).toEqual(['7', '007']);
    });

    test('builds legacy playlist listings without decoding the tracks', async () => {
        await putOne('user_playlists', {
            id: 'old',
            tracks: [null, {}, { id: 'a', album: { id: '1', cover: 'art' } }, { id: 'b' }],
        });
        const decode = vi.spyOn(wire, 'decodeTrack');
        try {
            const [summary] = await getPlaylists();
            expect(decode).not.toHaveBeenCalled();
            expect(summary).toMatchObject({ tracks: [], images: ['art'], numberOfTracks: 2 });
            const [full] = await getPlaylists({ includeTracks: true });
            expect(full?.tracks.map((t) => t.id)).toEqual(['a', 'b']);
            expect({ ...full, tracks: [] }).toEqual(summary);
        } finally {
            decode.mockRestore();
        }
    });

    test('manages playlists', async () => {
        const playlist = await createPlaylist('Mix');
        await addTracksToPlaylist(playlist.id, [track('t1'), track('t1'), track('t2')]);
        expect((await getPlaylist(playlist.id))?.tracks.map((t) => t.id)).toEqual(['t1', 't2']);
        await removeTrackFromPlaylist(playlist.id, 't1');
        expect((await getPlaylist(playlist.id))?.tracks.map((t) => t.id)).toEqual(['t2']);
        await deletePlaylist(playlist.id);
        expect(await getPlaylist(playlist.id)).toBeUndefined();
    });

    test('keeps at most three pins, evicting the oldest', async () => {
        for (const id of ['album1', 'album2', 'album3', 'album4']) {
            expect(await togglePinned({ type: 'album', item: album(id) })).toBe(true);
        }
        const ids = (await getPinned()).map((p) => p.id);
        expect(ids).toHaveLength(3);
        expect(ids).toContain('album4');
        expect(ids).not.toContain('album1');
    });
});
