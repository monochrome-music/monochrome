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
