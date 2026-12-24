import type { UserFolder } from '../types';
import { emitLibraryChange } from './events';
import type { StoredHistoryEntry } from './history';
import { FAVORITE_STORES, getAll, request, transact } from './idb';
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
    if (item.shared) {
        delete item.shared;
        item.id = `copy-${String(item.id)}`;
    }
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
        user_playlists: userPlaylists.map((playlist) => (playlist.shared ? { ...playlist, shared: true } : playlist)),
        user_folders: folders,
    };
};

const WRITE_BATCH = 256;

export const importLibrary = async (
    data: Partial<{ [K in BackupStore]: unknown }>,
    { clear = false, keepShared = false, signal }: { clear?: boolean; keepShared?: boolean; signal?: AbortSignal } = {}
): Promise<boolean> => {
    const batches = BACKUP_STORES.flatMap((store) => {
        const items = toArray(data[store]);
        return items && (clear || items.length) ? [{ store, items }] : [];
    });
    if (!batches.some(({ items }) => items.length)) return false;
    await transact(
        batches.map(({ store }) => store),
        'readwrite',
        async (tx) => {
            let queued = 0;
            for (const { store, items } of batches) {
                const target = tx.objectStore(store);
                const keyPath = typeof target.keyPath === 'string' ? target.keyPath : 'id';
                const kept =
                    clear && keepShared && store === 'user_playlists'
                        ? (await request(target.getAll() as IDBRequest<StoredUserPlaylist[]>)).filter(
                              (playlist) => playlist.shared
                          )
                        : [];
                if (clear) target.clear();
                for (const item of items) {
                    const write = target.put(prepare(item, keyPath));
                    // Requests run in order. Bound the backlog without a round trip per row.
                    if (++queued % WRITE_BATCH === 0) await request(write);
                }
                for (const playlist of kept) target.put(playlist);
            }
        },
        signal
    );
    emitLibraryChange({ type: 'import' });
    return true;
};
