import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { exportLibrary, importLibrary } from './backup';
import { onLibraryChange } from './events';
import { closeDatabase, openDatabase, setDatabaseName, transact } from './idb';

beforeEach(async () => {
    await setDatabaseName(`backup-${crypto.randomUUID()}`);
    await importLibrary({ favorites_tracks: [{ id: 'old' }], favorites_albums: [{ id: 'album' }] });
});

afterEach(async () => {
    vi.restoreAllMocks();
    await closeDatabase();
});

test('restores multiple stores in one transaction and only notifies after commit', async () => {
    const spy = vi.spyOn(await openDatabase(), 'transaction');
    const listener = vi.fn();
    const off = onLibraryChange(listener);
    try {
        const tracks = Array.from({ length: 600 }, (_, id) => ({ id }));
        await importLibrary({ favorites_tracks: tracks, favorites_albums: [] }, { clear: true });
        expect(spy).toHaveBeenCalledTimes(1);
        expect(listener).toHaveBeenCalledExactlyOnceWith({ type: 'import' });
        expect(await exportLibrary()).toMatchObject({ favorites_tracks: tracks, favorites_albums: [] });
    } finally {
        off();
    }
});

test('a bad row after a batch rolls back all stores, including clears', async () => {
    const before = await exportLibrary();
    const data = {
        favorites_tracks: Array.from({ length: 300 }, (_, id) => ({ id })),
        favorites_albums: [{ id: 'new', invalid: () => undefined }],
    };
    await expect(importLibrary(data, { clear: true })).rejects.toThrow();
    expect(await exportLibrary()).toEqual(before);
});

test('keeps the library on empty restores and aborted transactions', async () => {
    const before = await exportLibrary();
    expect(await importLibrary({ favorites_tracks: [] }, { clear: true })).toBe(false);
    const controller = new AbortController();
    await expect(
        transact(
            'favorites_tracks',
            'readwrite',
            (tx) => {
                tx.objectStore('favorites_tracks').clear();
                controller.abort();
            },
            controller.signal
        )
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(await exportLibrary()).toEqual(before);
});
