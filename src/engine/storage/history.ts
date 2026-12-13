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
        const all = await request(store.getAll() as IDBRequest<StoredHistoryEntry[]>);
        const last = all.reduce((max, item) => Math.max(max, item.timestamp), 0);
        const timestamp = Math.max(Date.now(), last + 1);
        for (const item of all) {
            if (String(item.id) === track.id) await request(store.delete(item.timestamp));
        }
        await request(store.put({ ...encodeTrack(track), timestamp }));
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
