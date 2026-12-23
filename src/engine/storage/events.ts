import type { Favorite, FavoriteKind, HistoryEntry, UserFolder, UserPlaylist } from '../types';

export type LibraryChange =
    | { type: 'favorite'; kind: FavoriteKind; updates: readonly { id: string; item: Favorite | null }[] }
    | { type: 'history'; entry: HistoryEntry | null }
    | { type: 'playlist'; action: 'create' | 'update' | 'delete'; playlist: UserPlaylist; local?: boolean }
    | { type: 'folder'; action: 'create' | 'update' | 'delete'; folder: UserFolder }
    | { type: 'pinned' }
    | { type: 'import'; push?: boolean };

type LibraryListener = (change: LibraryChange) => void;

const listeners = new Set<LibraryListener>();

export const onLibraryChange = (listener: LibraryListener): (() => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const emitLibraryChange = (change: LibraryChange): void => {
    for (const listener of listeners) listener(change);
};
