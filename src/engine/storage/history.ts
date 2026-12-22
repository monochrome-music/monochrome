import type { HistoryEntry, Track } from '../types';
import { emitLibraryChange } from './events';
import { getAll, request, transact } from './idb';
import type { StoredTrack } from './stored';
import { decodeTrack, encodeTrack } from './wire';

const STORE = 'history_tracks';

export type StoredHistoryEntry = StoredTrack & { timestamp: number };

const decodeEntry = (raw: StoredHistoryEntry): HistoryEntry => ({ track: decodeTrack(raw), timestamp: raw.timestamp });

export const addToHistory = async (track: Track): Promise<HistoryEntry> => {
    const entry = await transact(STORE, 'readwrite', async (tx) => {
        const store = tx.objectStore(STORE);
        const byTrack = store.index('id');
        // Imports can store the same ID as a number. Don't conflate padded or rounded IDs.
        const numeric = Number(track.id);
        const [newest, strings, numbers] = await Promise.all([
            request(store.openKeyCursor(null, 'prev')),
            request(byTrack.getAllKeys(track.id)),
            Number.isFinite(numeric) && String(numeric) === track.id ? request(byTrack.getAllKeys(numeric)) : [],
        ]);
        const last = Number(newest?.primaryKey) || 0;
        const timestamp = Math.max(Date.now(), last + 1);
        for (const key of [...strings, ...numbers]) store.delete(key);
        store.put({ ...encodeTrack(track), timestamp });
        return { track, timestamp };
    });
    emitLibraryChange({ type: 'history', entry });
    return entry;
};

export const getHistory = async (): Promise<HistoryEntry[]> => {
    const raw = await getAll<StoredHistoryEntry>(STORE);
    return raw.sort((a, b) => b.timestamp - a.timestamp).map(decodeEntry);
};

export const clearHistory = async (): Promise<void> => {
    await transact(STORE, 'readwrite', async (tx) => {
        await request(tx.objectStore(STORE).clear());
    });
    emitLibraryChange({ type: 'history', entry: null });
};
