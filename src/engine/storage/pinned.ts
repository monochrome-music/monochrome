import type { Album, Artist, PinnedItem, UserPlaylist } from '../types';
import { emitLibraryChange } from './events';
import { getAll, request, transact } from './idb';

const STORE = 'pinned_items';
const MAX_PINNED = 3;

export type Pinnable =
    { type: 'album'; item: Album } | { type: 'artist'; item: Artist } | { type: 'user-playlist'; item: UserPlaylist };

const HREF: Record<Pinnable['type'], string> = {
    album: '/album/',
    artist: '/artist/',
    'user-playlist': '/userplaylist/',
};

const toPinned = (pin: Pinnable): Omit<PinnedItem, 'pinnedAt'> => {
    const base = { id: pin.item.id, type: pin.type, href: `${HREF[pin.type]}${pin.item.id}`, images: [] };
    switch (pin.type) {
        case 'album':
            return { ...base, name: pin.item.title, cover: pin.item.cover };
        case 'artist':
            return { ...base, name: pin.item.name, cover: pin.item.picture };
        case 'user-playlist':
            return { ...base, name: pin.item.name, cover: pin.item.cover, images: pin.item.images };
    }
};

export const getPinned = async (): Promise<PinnedItem[]> =>
    (await getAll<PinnedItem>(STORE))
        .map((p) => ({ ...p, id: String(p.id), images: p.images ?? [] }))
        .sort((a, b) => b.pinnedAt - a.pinnedAt);

export const togglePinned = async (pin: Pinnable): Promise<boolean> => {
    const entry = toPinned(pin);
    const pinned = await transact(STORE, 'readwrite', async (tx) => {
        const store = tx.objectStore(STORE);
        if (await request(store.get(entry.id))) {
            await request(store.delete(entry.id));
            return false;
        }
        const all = await request(store.getAll() as IDBRequest<PinnedItem[]>);
        const oldestFirst = [...all].sort((a, b) => a.pinnedAt - b.pinnedAt);
        for (const item of oldestFirst.slice(0, Math.max(0, all.length - MAX_PINNED + 1))) {
            await request(store.delete(item.id));
        }
        const latest = all.reduce((max, item) => Math.max(max, item.pinnedAt || 0), 0);
        await request(store.put({ ...entry, pinnedAt: Math.max(Date.now(), latest + 1) }));
        return true;
    });
    emitLibraryChange({ type: 'pinned' });
    return pinned;
};

export const reorderPinned = async (items: PinnedItem[]): Promise<void> => {
    const top = Date.now();
    await transact(STORE, 'readwrite', async (tx) => {
        const store = tx.objectStore(STORE);
        for (const [index, item] of items.entries()) await request(store.put({ ...item, pinnedAt: top - index }));
    });
    emitLibraryChange({ type: 'pinned' });
};
