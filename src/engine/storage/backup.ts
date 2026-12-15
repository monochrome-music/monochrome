import type { UserFolder } from '../types';
import { emitLibraryChange } from './events';
import type { StoredHistoryEntry } from './history';
import { FAVORITE_STORES, getAll, request, transact, type StoreName } from './idb';
import type { Stored, StoredUserPlaylist } from './stored';

interface LibraryBackup {
    favorites_tracks: Stored<'track'>[];
    favorites_albums: Stored<'album'>[];
    favorites_artists: Stored<'artist'>[];
    favorites_playlists: Stored<'playlist'>[];
    favorites_mixes: Stored<'mix'>[];
    history_tracks: StoredHistoryEntry[];
    user_playlists: StoredUserPlaylist[];
    user_folders: UserFolder[];
}

type BackupStore = keyof LibraryBackup;

const BACKUP_STORES: readonly BackupStore[] = [
    FAVORITE_STORES.track,
    FAVORITE_STORES.album,
    FAVORITE_STORES.artist,
    FAVORITE_STORES.playlist,
    FAVORITE_STORES.mix,
    'history_tracks',
    'user_playlists',
    'user_folders',
];

type Row = { [key: string]: unknown };

const isNumeric = (value: unknown): value is string =>
    typeof value === 'string' && /^\d+$/.test(value) && Number.isSafeInteger(Number(value));

const isKey = (value: unknown): boolean =>
    (typeof value === 'string' && value.length > 0) || (typeof value === 'number' && Number.isFinite(value));

const prepare = (raw: Row, keyPath: string): Row => {
    const item: Row = { ...raw };
    if (isNumeric(item.id)) item.id = Number(item.id);
    const album = item.album as Row | null | undefined;
    if (album && isNumeric(album.id)) item.album = { ...album, id: Number(album.id) };
    if (Array.isArray(item.artists)) {
        item.artists = (item.artists as Row[]).map((a) => (isNumeric(a?.id) ? { ...a, id: Number(a.id) } : a));
    }
    if (!isKey(item[keyPath])) {
        if (keyPath === 'uuid') item.uuid = crypto.randomUUID();
        else if (keyPath === 'timestamp') item.timestamp = Date.now() + Math.random();
        else item.id = item.trackId || item.albumId || item.artistId || `${Date.now()}-${Math.random()}`;
    }
    return item;
};

const toArray = (value: unknown): Row[] | undefined => {
    if (value === undefined || value === null) return undefined;
    return (Array.isArray(value) ? value : Object.values(value as object)).filter(
        (item): item is Row => typeof item === 'object' && item !== null
    );
};

export const exportLibrary = async (): Promise<LibraryBackup> => {
    const [tracks, albums, artists, playlists, mixes, history, userPlaylists, folders] = await Promise.all([
        getAll<Stored<'track'>>(FAVORITE_STORES.track),
        getAll<Stored<'album'>>(FAVORITE_STORES.album),
        getAll<Stored<'artist'>>(FAVORITE_STORES.artist),
        getAll<Stored<'playlist'>>(FAVORITE_STORES.playlist),
        getAll<Stored<'mix'>>(FAVORITE_STORES.mix),
        getAll<StoredHistoryEntry>('history_tracks'),
        getAll<StoredUserPlaylist>('user_playlists'),
        getAll<UserFolder>('user_folders'),
    ]);
    return {
        favorites_tracks: tracks,
        favorites_albums: albums,
        favorites_artists: artists,
        favorites_playlists: playlists,
        favorites_mixes: mixes,
        history_tracks: history,
        user_playlists: userPlaylists,
        user_folders: folders,
    };
};

const importStore = (store: StoreName, items: Row[] | undefined, clear: boolean): Promise<boolean> => {
    if (items === undefined || (!items.length && !clear)) return Promise.resolve(false);
    return transact(store, 'readwrite', async (tx) => {
        const target = tx.objectStore(store);
        const keyPath = typeof target.keyPath === 'string' ? target.keyPath : 'id';
        if (clear) {
            const count = await request(target.count());
            if (count) await request(target.clear());
            if (!items.length) return count > 0;
        }
        for (const item of items) await request(target.put(prepare(item, keyPath)));
        return true;
    });
};

export const importLibrary = async (
    data: Partial<{ [K in BackupStore]: unknown }>,
    { clear = false } = {}
): Promise<boolean> => {
    const arrays = BACKUP_STORES.map((store) => [store, toArray(data[store])] as const);
    if (clear && arrays.every(([, items]) => !items?.length)) return false;
    const results = await Promise.all(arrays.map(([store, items]) => importStore(store, items, clear)));
    const changed = results.some(Boolean);
    if (changed) emitLibraryChange({ type: 'import' });
    return changed;
};
