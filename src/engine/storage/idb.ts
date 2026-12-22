const VERSION = 12;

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

const upgrade = (db: IDBDatabase, tx: IDBTransaction): void => {
    for (const store of Object.values(FAVORITE_STORES)) {
        const keyPath = store === 'favorites_playlists' ? 'uuid' : 'id';
        ensureStore(db, store, { keyPath }, ['addedAt', false]);
    }
    ensureStore(db, 'history_tracks', { keyPath: 'timestamp' }, ['timestamp', true]);
    const history = tx.objectStore('history_tracks');
    if (!history.indexNames.contains('id')) history.createIndex('id', 'id');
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
        req.onupgradeneeded = () => upgrade(req.result, req.transaction!);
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
    signal?: AbortSignal
): Promise<T> => {
    let tx: IDBTransaction;
    const db = await openDatabase();
    signal?.throwIfAborted();
    try {
        tx = db.transaction(stores, mode);
    } catch (error) {
        if (!(error instanceof DOMException && error.name === 'InvalidStateError')) throw error;
        connection = null;
        const reopened = await openDatabase();
        signal?.throwIfAborted();
        tx = reopened.transaction(stores, mode);
    }
    const done = new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
    });
    const abort = () => {
        try {
            tx.abort();
        } catch {
            // Already committing or aborted by an IndexedDB request.
        }
    };
    signal?.addEventListener('abort', abort, { once: true });
    try {
        const [result] = await Promise.all([work(tx), done]);
        return result;
    } catch (error) {
        // Synchronous errors (e.g. cloning an invalid row) do not abort a transaction.
        abort();
        await done.catch(() => undefined);
        throw signal?.reason ?? error;
    } finally {
        signal?.removeEventListener('abort', abort);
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
