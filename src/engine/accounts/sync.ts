import { exportLibrary, importLibrary } from '../storage/backup';
import { onLibraryChange, type LibraryChange } from '../storage/events';
import type { Stored } from '../storage/stored';
import { encodeFavorite, encodeTrack, favoriteKey } from '../storage/wire';
import { encodeUserPlaylist } from '../storage/wire-playlists';
import type { FavoriteKind } from '../types';
import { dataApi } from './client';
import { hasCustomDatabase } from './config';
import { fetchCloudRecord, forgetCloudRecord, patchCloudRecord, type CloudLibrary, type CloudPatch } from './cloud';

const HISTORY_LIMIT = 100;

const LIBRARY_KEYS: Partial<Record<FavoriteKind, keyof CloudLibrary>> = {
    track: 'tracks',
    album: 'albums',
    artist: 'artists',
    playlist: 'playlists',
    mix: 'mixes',
};

const mergeMissing = <T>(
    target: Record<string, T>,
    items: readonly T[],
    keyOf: (item: T) => string | number
): boolean => {
    let added = false;
    for (const item of items) {
        const raw = keyOf(item);
        if (typeof raw === 'number' && !Number.isSafeInteger(raw)) continue;
        const key = String(raw);
        if (target[key]) continue;
        target[key] = item;
        added = true;
    }
    return added;
};

const mergeHistory = <T extends { timestamp: number }>(...lists: T[][]): T[] => {
    const seen = new Set<number>();
    return lists
        .flat()
        .filter((entry) => entry?.timestamp)
        .sort((a, b) => b.timestamp - a.timestamp)
        .filter((entry) => !seen.has(entry.timestamp) && seen.add(entry.timestamp))
        .slice(0, HISTORY_LIMIT);
};

let syncing: Promise<void> | null = null;

const runMerge = async (): Promise<void> => {
    const cloud = await fetchCloudRecord({ fresh: true });
    const local = await exportLibrary();
    const library: CloudLibrary = {
        tracks: { ...cloud.library.tracks },
        albums: { ...cloud.library.albums },
        artists: { ...cloud.library.artists },
        playlists: { ...cloud.library.playlists },
        mixes: { ...cloud.library.mixes },
    };
    const byId = (item: { id: string | number }) => item.id;
    const replacedAlbums = new Set(
        Object.values(cloud.library.albums)
            .map((album) => (album as { legacyId?: unknown } | null)?.legacyId)
            .filter((id) => id != null)
            .map(String)
    );
    const libraryChanged = [
        mergeMissing(library.tracks, local.favorites_tracks, byId),
        mergeMissing(
            library.albums,
            local.favorites_albums.filter((album) => !replacedAlbums.has(String(album.id))),
            byId
        ),
        mergeMissing(library.artists, local.favorites_artists, byId),
        mergeMissing(library.playlists, local.favorites_playlists, (p) => favoriteKey('playlist', p)),
        mergeMissing(library.mixes, local.favorites_mixes, byId),
    ].some(Boolean);
    const userPlaylists = { ...cloud.userPlaylists };
    const userFolders = { ...cloud.userFolders };
    const playlistsChanged = mergeMissing(userPlaylists, local.user_playlists, byId);
    const foldersChanged = mergeMissing(userFolders, local.user_folders, byId);
    const history = mergeHistory(cloud.history, local.history_tracks);
    const historyChanged = JSON.stringify(history) !== JSON.stringify(cloud.history);

    if (libraryChanged || playlistsChanged || foldersChanged || historyChanged) {
        await patchCloudRecord({ library, userPlaylists, userFolders, history });
    }
    await importLibrary(
        {
            favorites_tracks: Object.values(library.tracks),
            favorites_albums: Object.values(library.albums),
            favorites_artists: Object.values(library.artists),
            favorites_playlists: Object.values(library.playlists),
            favorites_mixes: Object.values(library.mixes),
            history_tracks: history,
            user_playlists: Object.values(userPlaylists),
            user_folders: Object.values(userFolders),
        },
        { clear: true }
    );
};

interface LegacyStatus {
    status?: string;
}

const LEGACY_POLL_MS = 5000;
const LEGACY_MAX_POLLS = 720;
let migrating = false;

const legacyStatus = (method: 'GET' | 'POST'): Promise<LegacyStatus | null> =>
    dataApi<LegacyStatus>('/api/sync/legacy', { method }).catch(() => null);

const reloadFromCloud = async (): Promise<void> => {
    const cloud = await fetchCloudRecord({ fresh: true });
    await importLibrary(
        {
            favorites_tracks: Object.values(cloud.library.tracks),
            favorites_albums: Object.values(cloud.library.albums),
            favorites_artists: Object.values(cloud.library.artists),
            favorites_playlists: Object.values(cloud.library.playlists),
            favorites_mixes: Object.values(cloud.library.mixes),
            history_tracks: cloud.history,
            user_playlists: Object.values(cloud.userPlaylists),
            user_folders: Object.values(cloud.userFolders),
        },
        { clear: true }
    );
};

const migrateLegacyIds = async (): Promise<void> => {
    if (migrating || hasCustomDatabase()) return;
    migrating = true;
    try {
        let state = await legacyStatus('POST');
        if (state?.status !== 'running') return;
        for (let i = 0; i < LEGACY_MAX_POLLS && state?.status === 'running'; i++) {
            await new Promise((resolve) => setTimeout(resolve, LEGACY_POLL_MS));
            state = (await legacyStatus('GET')) ?? state;
        }
        await (syncing ?? Promise.resolve());
        await reloadFromCloud();
    } finally {
        migrating = false;
    }
};

export const mergeCloudLibrary = (): Promise<void> => {
    syncing ??= runMerge().finally(() => {
        syncing = null;
        void migrateLegacyIds().catch(() => undefined);
    });
    return syncing;
};

const patchFor = async (change: LibraryChange): Promise<CloudPatch | null> => {
    if (change.type === 'import') {
        if (change.push) await mergeCloudLibrary();
        return null;
    }
    const record = await fetchCloudRecord();
    switch (change.type) {
        case 'favorite': {
            const key = LIBRARY_KEYS[change.kind];
            if (!key) return null;
            const section: Record<string, Stored> = { ...record.library[key] };
            if (change.item) section[change.id] = encodeFavorite(change.kind, change.item, change.item.addedAt);
            else delete section[change.id];
            return { library: { ...record.library, [key]: section } };
        }
        case 'history':
            return {
                history: change.entry
                    ? [
                          { ...encodeTrack(change.entry.track), timestamp: change.entry.timestamp },
                          ...record.history,
                      ].slice(0, HISTORY_LIMIT)
                    : [],
            };
        case 'playlist': {
            const userPlaylists = { ...record.userPlaylists };
            if (change.action === 'delete') delete userPlaylists[change.playlist.id];
            else userPlaylists[change.playlist.id] = encodeUserPlaylist(change.playlist);
            return { userPlaylists };
        }
        case 'folder': {
            const userFolders = { ...record.userFolders };
            if (change.action === 'delete') delete userFolders[change.folder.id];
            else userFolders[change.folder.id] = change.folder;
            return { userFolders };
        }
        default:
            return null;
    }
};

export const startCloudSync = (onError: (error: unknown) => void): (() => void) => {
    let queue = Promise.resolve();
    const unsubscribe = onLibraryChange((change) => {
        if (syncing) return;
        queue = queue
            .then(async () => {
                const patch = await patchFor(change);
                if (patch) await patchCloudRecord(patch);
            })
            .catch(onError);
    });
    return () => {
        unsubscribe();
        forgetCloudRecord();
    };
};

export const clearCloudData = async (): Promise<void> => {
    await patchCloudRecord({
        library: { tracks: {}, albums: {}, artists: {}, playlists: {}, mixes: {} },
        history: [],
        userPlaylists: {},
        userFolders: {},
    });
    forgetCloudRecord();
};
