import type { Favorite, FavoriteItems, FavoriteKind, Id } from '../types';
import { emitLibraryChange } from './events';
import { FAVORITE_STORES, getAll, request, transact } from './idb';
import type { Stored } from './stored';
import { decodeFavorite, encodeFavorite } from './wire';

const keyCandidates = (id: Id): IDBValidKey[] => (/^\d+$/.test(id) ? [id, Number(id)] : [id]);

const findKey = async (store: IDBObjectStore, id: Id): Promise<IDBValidKey | null> => {
    for (const key of keyCandidates(id)) {
        if ((await request(store.count(key))) > 0) return key;
    }
    return null;
};

export const getFavorites = async <K extends FavoriteKind>(kind: K): Promise<Favorite<K>[]> => {
    const raw = await getAll<Stored<K>>(FAVORITE_STORES[kind]);
    return raw.map((item) => decodeFavorite(kind, item)).sort((a, b) => b.addedAt - a.addedAt);
};

export const getFavorite = <K extends FavoriteKind>(kind: K, id: Id): Promise<Favorite<K> | null> => {
    const name = FAVORITE_STORES[kind];
    return transact(name, 'readonly', async (tx) => {
        const store = tx.objectStore(name);
        const key = await findKey(store, id);
        if (key === null) return null;
        const raw = await request<Stored<K> | undefined>(store.get(key));
        return raw ? decodeFavorite(kind, raw) : null;
    });
};

export const isFavorite = (kind: FavoriteKind, id: Id): Promise<boolean> => {
    const name = FAVORITE_STORES[kind];
    return transact(name, 'readonly', async (tx) => (await findKey(tx.objectStore(name), id)) !== null);
};

export const setFavorite = async <K extends FavoriteKind>(
    kind: K,
    item: FavoriteItems[K],
    favorite: boolean
): Promise<boolean> => {
    const name = FAVORITE_STORES[kind];
    const addedAt = Date.now();
    const changed = await transact(name, 'readwrite', async (tx) => {
        const store = tx.objectStore(name);
        const key = await findKey(store, item.id);
        if (favorite === (key !== null)) return false;
        if (key !== null) await request(store.delete(key));
        else await request(store.put(encodeFavorite(kind, item, addedAt)));
        return true;
    });
    if (changed) {
        const stored = favorite ? ({ ...item, addedAt } as Favorite<K>) : null;
        emitLibraryChange({ type: 'favorite', kind, updates: [{ id: item.id, item: stored }] });
    }
    return favorite;
};

export const insertFavorites = async <K extends FavoriteKind>(
    kind: K,
    items: readonly FavoriteItems[K][],
    { onAdded, onInvalid }: { onAdded?: (item: Favorite<K>) => void; onInvalid?: () => void }
): Promise<number> => {
    if (!items.length) return 0;
    const name = FAVORITE_STORES[kind];
    const now = Date.now();
    return transact(name, 'readwrite', async (tx) => {
        const store = tx.objectStore(name);
        const keys = new Set(await request(store.getAllKeys()));
        let added = 0;
        for (const item of items) {
            if (keyCandidates(item.id).some((key) => keys.has(key))) continue;
            keys.add(item.id);
            const addedAt = now + added;
            let row: Stored<K>;
            try {
                row = encodeFavorite(kind, item, addedAt);
            } catch (error) {
                if (!onInvalid) throw error;
                onInvalid();
                continue;
            }
            const write = store.add(row);
            onAdded?.({ ...item, addedAt } as Favorite<K>);
            if (++added % 256 === 0) await request(write);
        }
        return added;
    });
};

export const addFavorites = async <K extends FavoriteKind>(
    kind: K,
    items: readonly FavoriteItems[K][]
): Promise<Favorite<K>[]> => {
    const added: Favorite<K>[] = [];
    await insertFavorites(kind, items, { onAdded: (item) => added.push(item) });
    if (added.length) {
        emitLibraryChange({
            type: 'favorite',
            kind,
            updates: added.map((item) => ({ id: item.id, item: item as Favorite })),
        });
    }
    return added;
};

export const toggleFavorite = async <K extends FavoriteKind>(kind: K, item: FavoriteItems[K]): Promise<boolean> =>
    setFavorite(kind, item, !(await isFavorite(kind, item.id)));
