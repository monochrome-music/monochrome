import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { closeDatabase, setDatabaseName } from '@/engine/storage/idb';
import { decodeTrack } from '@/engine/storage/wire';
import { useLibrary } from './library';

beforeEach(async () => {
    await setDatabaseName(`store-${crypto.randomUUID()}`);
    await useLibrary.getState().load();
});

afterEach(async () => {
    vi.restoreAllMocks();
    await closeDatabase();
});

test('playback, replay and clear update history without full reads', async () => {
    const reads = vi.spyOn(IDBObjectStore.prototype, 'getAll');
    const { addToHistory, clearHistory } = useLibrary.getState();
    for (const id of ['a', 'b', 'a']) await addToHistory(decodeTrack({ id }));
    expect(useLibrary.getState().history.map(({ track }) => track.id)).toEqual(['a', 'b']);
    await clearHistory();
    expect(useLibrary.getState().history).toEqual([]);
    expect(reads).not.toHaveBeenCalled();
});

test('playlist edits update just the affected summary without rereading the library', async () => {
    const reads = vi.spyOn(IDBObjectStore.prototype, 'getAll');
    const { createPlaylist, addTracksToPlaylist, deletePlaylist } = useLibrary.getState();
    const first = await createPlaylist('First');
    const other = await createPlaylist('Other');
    const unchanged = useLibrary.getState().playlists.find((p) => p.id === other.id);
    await addTracksToPlaylist(first.id, [decodeTrack({ id: '1', album: { id: 'a', cover: 'art' } })]);
    expect(useLibrary.getState().playlists.find((p) => p.id === first.id)).toMatchObject({
        tracks: [],
        numberOfTracks: 1,
        images: ['art'],
    });
    await deletePlaylist(first.id);
    expect(useLibrary.getState().playlists).toHaveLength(1);
    expect(useLibrary.getState().playlists[0]).toBe(unchanged);
    expect(reads).not.toHaveBeenCalled();
});
