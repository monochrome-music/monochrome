import { exportLibrary, importLibrary } from '../storage/backup';
import { onLibraryChange, type LibraryChange } from '../storage/events';
import type { Stored } from '../storage/stored';
import { encodeFavorite, encodeTrack, favoriteKey } from '../storage/wire';
import { encodeUserPlaylist } from '../storage/wire-playlists';
import type { FavoriteKind } from '../types';
import { dataApi } from './client';
import { hasCustomDatabase } from './config';
import {
    fetchCloudRecord,
    forgetCloudRecord,
    patchCloudRecord,
    type CloudLibrary,
    type CloudPatch,
    type CloudRecord,
} from './cloud';
import { forgetKnown, isRemoved, rememberKnown, type Removed } from './known';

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
    keyOf: (item: T) => string | number,
    removed: Removed
): boolean => {
    let added = false;
    for (const item of items) {
        const raw = keyOf(item);
        if (typeof raw === 'number' && !Number.isSafeInteger(raw)) continue;
        const key = String(raw);
        if (target[key] || removed(key)) continue;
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

const legacyIdsOf = (items: Record<string, unknown>): Set<string> =>
    new Set(
        Object.values(items)
            .map((item) => (item as { legacyId?: unknown } | null)?.legacyId)
            .filter((id) => id != null)
            .map(String)
    );

const loadRecord = async (record: CloudRecord): Promise<void> => {
    await importLibrary(
        {
            favorites_tracks: Object.values(record.library.tracks),
            favorites_albums: Object.values(record.library.albums),
            favorites_artists: Object.values(record.library.artists),
            favorites_playlists: Object.values(record.library.playlists),
            favorites_mixes: Object.values(record.library.mixes),
            history_tracks: record.history,
            user_playlists: Object.values(record.userPlaylists),
            user_folders: Object.values(record.userFolders),
        },
        { clear: true }
    );
    rememberKnown(record);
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
    const removed = isRemoved(cloud);
    const replacedTracks = legacyIdsOf(cloud.library.tracks);
    const replacedAlbums = legacyIdsOf(cloud.library.albums);
    const libraryChanged = [
        mergeMissing(
            library.tracks,
            local.favorites_tracks.filter((track) => !replacedTracks.has(String(track.id))),
            byId,
            removed('tracks')
        ),
        mergeMissing(
            library.albums,
            local.favorites_albums.filter((album) => !replacedAlbums.has(String(album.id))),
            byId,
            removed('albums')
        ),
        mergeMissing(library.artists, local.favorites_artists, byId, removed('artists')),
        mergeMissing(
            library.playlists,
            local.favorites_playlists,
            (p) => favoriteKey('playlist', p),
            removed('playlists')
        ),
        mergeMissing(library.mixes, local.favorites_mixes, byId, removed('mixes')),
    ].some(Boolean);
    const userPlaylists = { ...cloud.userPlaylists };
    const userFolders = { ...cloud.userFolders };
    const playlistsChanged = mergeMissing(userPlaylists, local.user_playlists, byId, removed('userPlaylists'));
    const foldersChanged = mergeMissing(userFolders, local.user_folders, byId, removed('userFolders'));
    const history = mergeHistory(cloud.history, local.history_tracks);
    const historyChanged = JSON.stringify(history) !== JSON.stringify(cloud.history);

    const changed = libraryChanged || playlistsChanged || foldersChanged || historyChanged;
    const record = changed ? await patchCloudRecord({ library, userPlaylists, userFolders, history }) : cloud;
    await loadRecord(record);
};

interface LegacyStatus {
    status?: string;
}

const LEGACY_POLL_MS = 5000;
const LEGACY_MAX_POLLS = 720;
let migrating = false;

const legacyStatus = (method: 'GET' | 'POST'): Promise<LegacyStatus | null> =>
    dataApi<LegacyStatus>('/api/sync/legacy', { method }).catch(() => null);

const reloadFromCloud = async (): Promise<void> => loadRecord(await fetchCloudRecord({ fresh: true }));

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
                if (patch) rememberKnown(await patchCloudRecord(patch));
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
    forgetKnown();
    forgetCloudRecord();
};
