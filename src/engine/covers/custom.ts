import { deleteOne, transact, request } from '@/engine/storage/idb';
import type { Id, Track } from '@/engine/types';
import { prepareCover } from './image';

export interface CoverTarget {
    key: string;
    cover: string | null;
}

interface StoredCover {
    blob: Blob;
    cover: string | null;
}

interface CustomCover extends StoredCover {
    url: string;
}

type Failure = 'full' | 'failed';

export class CoverSaveError extends Error {
    readonly reason: Failure;

    constructor(reason: Failure, cause: unknown) {
        super('The cover could not be saved', { cause });
        this.reason = reason;
    }
}

const PREFIX = 'custom_cover:';
const covers = new Map<string, CustomCover>();
const listeners = new Set<() => void>();
let aliases = new Map<string, string>();
let loading: Promise<void> | null = null;

const emit = (): void => {
    aliases = new Map();
    for (const [key, { cover }] of covers) if (cover && !key.startsWith('track:')) aliases.set(cover, key);
    listeners.forEach((listener) => listener());
};

export const subscribeCustomCovers = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const albumCoverTarget = (album: { id: Id; cover?: string | null }): CoverTarget => ({
    key: `album:${album.id}`,
    cover: album.cover ?? null,
});

export const podcastCoverTarget = (podcast: { id: Id; image?: string | null }): CoverTarget => ({
    key: `podcast:${podcast.id}`,
    cover: podcast.image ?? null,
});

export const trackCoverTarget = (track: Track): CoverTarget => ({
    key: `track:${track.id}`,
    cover: track.album?.cover ?? null,
});

const parentKey = (track: Track): string | null => {
    if (track.source.type === 'podcast') return `podcast:${track.source.feedId}`;
    return track.album?.id ? `album:${track.album.id}` : null;
};

const aliasKey = (cover: string | null | undefined): string | undefined => (cover ? aliases.get(cover) : undefined);

export const customCoverKey = ({ key, cover }: CoverTarget): string | null => {
    if (covers.has(key)) return key;
    return key.startsWith('track:') ? null : (aliasKey(cover) ?? null);
};

export const customCover = (target: CoverTarget): CustomCover | undefined => {
    const key = customCoverKey(target);
    return key ? covers.get(key) : undefined;
};

export const customCoverById = (cover: string | null | undefined): CustomCover | undefined => {
    const key = aliasKey(cover);
    return key ? covers.get(key) : undefined;
};

export const customTrackCover = (track: Track): CustomCover | undefined => {
    const own = covers.get(`track:${track.id}`);
    if (own) return own;
    const parent = parentKey(track);
    return (parent && covers.get(parent)) || customCoverById(track.album?.cover);
};

const hold = (key: string, stored: StoredCover): void => {
    const previous = covers.get(key);
    covers.set(key, { ...stored, url: URL.createObjectURL(stored.blob) });
    if (previous) URL.revokeObjectURL(previous.url);
};

const release = (key: string): void => {
    const held = covers.get(key);
    if (!held) return;
    covers.delete(key);
    URL.revokeObjectURL(held.url);
};

const readAll = (): Promise<[string, StoredCover][]> =>
    transact('settings', 'readonly', async (tx) => {
        const store = tx.objectStore('settings');
        const range = IDBKeyRange.bound(PREFIX, `${PREFIX}\uffff`);
        const [keys, values] = await Promise.all([
            request(store.getAllKeys(range)),
            request(store.getAll(range) as IDBRequest<StoredCover[]>),
        ]);
        return keys.flatMap((key, index) => {
            const value = values[index];
            return value ? [[String(key).slice(PREFIX.length), value] as [string, StoredCover]] : [];
        });
    });

export const loadCustomCovers = (): Promise<void> => {
    loading ??= readAll()
        .then((stored) => {
            for (const [key, value] of stored) if (!covers.has(key)) hold(key, value);
            if (stored.length) emit();
        })
        .catch(() => undefined);
    return loading;
};

const isFull = (error: unknown): boolean => error instanceof Error && error.name === 'QuotaExceededError';

export const setCustomCover = async (target: CoverTarget, image: Blob): Promise<void> => {
    await loadCustomCovers();
    const stored: StoredCover = { blob: await prepareCover(image), cover: target.cover };
    try {
        await transact('settings', 'readwrite', (tx) =>
            request(tx.objectStore('settings').put(stored, PREFIX + target.key))
        );
    } catch (error) {
        throw new CoverSaveError(isFull(error) ? 'full' : 'failed', error);
    }
    hold(target.key, stored);
    emit();
};

export const resetCustomCover = async (target: CoverTarget): Promise<void> => {
    const key = customCoverKey(target);
    if (!key) return;
    await deleteOne('settings', PREFIX + key);
    release(key);
    emit();
};
