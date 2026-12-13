import type { Quality, Track } from '@/engine/types';

export interface OfflineEntry {
    key: string;
    file: string;
    size: number;
    quality: Quality;
    addedAt: number;
    track: Track;
    cover?: string;
    coverFile?: string;
}

export interface OfflineIndex {
    version: 1;
    tracks: OfflineEntry[];
    collections: Record<string, string[]>;
}

interface RestoredIndex {
    entries: OfflineEntry[];
    collections: [string, string[]][];
    orphans: string[];
    dirty: boolean;
}

export const hash = (value: string): string => {
    let h = 5381;
    for (let i = 0; i < value.length; i++) h = ((h << 5) + h + value.charCodeAt(i)) >>> 0;
    return h.toString(36);
};

export const fileBase = (key: string): string => `${key.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80)}-${hash(key)}`;

export const coverFileOf = (cover: string): string => `cover-${hash(cover)}.img`;

export const canSaveOffline = (track: Track): boolean => track.source.type === 'catalog' && !track.unavailable;

export const isCollectionSaved = (keys: readonly string[] | undefined, saved: ReadonlySet<string>): boolean =>
    !!keys?.length && keys.every((key) => saved.has(key));

export const restoreIndex = (index: OfflineIndex | null, sizes: ReadonlyMap<string, number>): RestoredIndex => {
    const entries: OfflineEntry[] = [];
    let dirty = false;
    for (const { coverFile, ...entry } of index?.tracks ?? []) {
        const size = sizes.get(entry.file);
        if (size === undefined) dirty = true;
        else entries.push(coverFile && sizes.has(coverFile) ? { ...entry, coverFile, size } : { ...entry, size });
    }
    const known = new Set(entries.flatMap((entry) => [entry.file, ...(entry.coverFile ? [entry.coverFile] : [])]));
    return {
        entries,
        collections: Object.entries(index?.collections ?? {}),
        orphans: [...sizes.keys()].filter((name) => !known.has(name)),
        dirty,
    };
};

export const newestFirst = (entries: Iterable<OfflineEntry>): Track[] =>
    [...entries].sort((a, b) => b.addedAt - a.addedAt).map((entry) => entry.track);

export const totalSize = (entries: Iterable<OfflineEntry>): number => {
    let bytes = 0;
    for (const entry of entries) bytes += entry.size;
    return bytes;
};
