const VERSION = 11;

export const FAVORITE_STORES = {
    track: 'favorites_tracks',
    video: 'favorites_videos',
    album: 'favorites_albums',
    artist: 'favorites_artists',
    playlist: 'favorites_playlists',
    mix: 'favorites_mixes',
} as const;

export type StoreName =
    | (typeof FAVORITE_STORES)[keyof typeof FAVORITE_STORES]
    | 'history_tracks'
    | 'user_playlists'
    | 'user_folders'
    | 'settings'
    | 'pinned_items';

let databaseName = 'MonochromeDB';
let connection: Promise<IDBDatabase> | null = null;

export const request = <T>(req: IDBRequest<T>): Promise<T> =>
    new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });

const ensureStore = (
    db: IDBDatabase,
    store: string,
    options: IDBObjectStoreParameters | undefined,
    index?: [string, boolean]
): void => {
    if (db.objectStoreNames.contains(store)) return;
    const created = db.createObjectStore(store, options);
    if (index) created.createIndex(index[0], index[0], { unique: index[1] });
};

const upgrade = (db: IDBDatabase): void => {
    for (const store of Object.values(FAVORITE_STORES)) {
        const keyPath = store === 'favorites_playlists' ? 'uuid' : 'id';
        ensureStore(db, store, { keyPath }, ['addedAt', false]);
    }
    ensureStore(db, 'history_tracks', { keyPath: 'timestamp' }, ['timestamp', true]);
    ensureStore(db, 'user_playlists', { keyPath: 'id' }, ['createdAt', false]);
    ensureStore(db, 'user_folders', { keyPath: 'id' }, ['createdAt', false]);
    ensureStore(db, 'settings', undefined);
    ensureStore(db, 'pinned_items', { keyPath: 'id' }, ['pinnedAt', false]);
    if (db.objectStoreNames.contains('track_ratings')) db.deleteObjectStore('track_ratings');
};

export const openDatabase = (): Promise<IDBDatabase> => {
    if (connection) return connection;
    connection = new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open(databaseName, VERSION);
        req.onupgradeneeded = () => upgrade(req.result);
        req.onsuccess = () => {
            const db = req.result;
            db.onversionchange = () => {
                db.close();
                connection = null;
            };
            db.onclose = () => {
                connection = null;
            };
            resolve(db);
        };
        req.onerror = () => {
            connection = null;
            reject(req.error);
        };
    });
    return connection;
};

export const closeDatabase = async (): Promise<void> => {
    const current = connection;
    connection = null;
    if (current) (await current).close();
};

export const setDatabaseName = async (next: string): Promise<void> => {
    await closeDatabase();
    databaseName = next;
};

export const transact = async <T>(
    stores: StoreName | StoreName[],
    mode: IDBTransactionMode,
    work: (tx: IDBTransaction) => Promise<T> | T,
    retried = false
): Promise<T> => {
    try {
        const db = await openDatabase();
        const tx = db.transaction(stores, mode);
        const done = new Promise<void>((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
        });
        const result = await work(tx);
        await done;
        return result;
    } catch (error) {
        if (!retried && error instanceof DOMException && error.name === 'InvalidStateError') {
            connection = null;
            return transact(stores, mode, work, true);
        }
        throw error;
    }
};

export const getAll = <T>(store: StoreName): Promise<T[]> =>
    transact(store, 'readonly', (tx) => request(tx.objectStore(store).getAll() as IDBRequest<T[]>));

export const getOne = <T>(store: StoreName, key: IDBValidKey): Promise<T | undefined> =>
    transact(store, 'readonly', (tx) => request(tx.objectStore(store).get(key) as IDBRequest<T | undefined>));

export const putOne = (store: StoreName, value: unknown, key?: IDBValidKey): Promise<void> =>
    transact(store, 'readwrite', async (tx) => {
        await request(tx.objectStore(store).put(value, key));
    });

export const deleteOne = (store: StoreName, key: IDBValidKey): Promise<void> =>
    transact(store, 'readwrite', async (tx) => {
        await request(tx.objectStore(store).delete(key));
    });
