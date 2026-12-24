import { delay } from '@/lib/async';
import { exportLibrary, importLibrary } from '../storage/backup';
import { onLibraryChange, type LibraryChange } from '../storage/events';
import type { Stored } from '../storage/stored';
import { encodeFavorite, encodeTrack, favoriteKey } from '../storage/wire';
import { encodeUserPlaylist } from '../storage/wire-playlists';
import type { FavoriteKind } from '../types';
import { dataApi } from './client';
import { hasCustomDatabase } from './config';
import {
    cloudSessionSignal,
    fetchCloudRecord,
    forgetCloudRecord,
    patchCloudRecord,
    type CloudLibrary,
    type CloudPatch,
    type CloudRecord,
} from './cloud';
import { longIdRepair } from './long-ids';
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

const indexed = <T extends { id: string | number }>(items: readonly T[]): Record<string, T> =>
    Object.fromEntries(items.map((item) => [String(item.id), item]));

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

const loadRecord = async (record: CloudRecord, signal: AbortSignal): Promise<void> => {
    signal.throwIfAborted();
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
        { clear: true, keepShared: true, signal }
    );
    signal.throwIfAborted();
    rememberKnown(record);
};

const syncing = new WeakMap<AbortSignal, Promise<void>>();

const runMerge = async (signal: AbortSignal): Promise<void> => {
    const cloud = await fetchCloudRecord({ fresh: true });
    signal.throwIfAborted();
    const { user_playlists, ...local } = await exportLibrary();
    const ownPlaylists = user_playlists.filter((playlist) => !playlist.shared);
    signal.throwIfAborted();
    const repair = longIdRepair([
        cloud,
        {
            library: {
                tracks: indexed(local.favorites_tracks),
                albums: indexed(local.favorites_albums),
                artists: indexed(local.favorites_artists),
            },
            history: local.history_tracks,
            userPlaylists: indexed(ownPlaylists),
        },
    ]);
    const repaired = {
        tracks: repair.records('track', cloud.library.tracks),
        albums: repair.records('album', cloud.library.albums),
        artists: repair.records('artist', cloud.library.artists),
    };
    const library: CloudLibrary = {
        tracks: { ...repaired.tracks },
        albums: { ...repaired.albums },
        artists: { ...repaired.artists },
        playlists: { ...cloud.library.playlists },
        mixes: { ...cloud.library.mixes },
    };
    const byId = (item: { id: string | number }) => item.id;
    const removed = isRemoved(cloud);
    const replacedTracks = legacyIdsOf(cloud.library.tracks);
    const replacedAlbums = legacyIdsOf(cloud.library.albums);
    const libraryChanged = [
        repaired.tracks !== cloud.library.tracks,
        repaired.albums !== cloud.library.albums,
        repaired.artists !== cloud.library.artists,
        mergeMissing(
            library.tracks,
            local.favorites_tracks
                .map((track) => repair.item('track', track))
                .filter((track) => !replacedTracks.has(String(track.id))),
            byId,
            removed('tracks')
        ),
        mergeMissing(
            library.albums,
            local.favorites_albums
                .map((album) => repair.item('album', album))
                .filter((album) => !replacedAlbums.has(String(album.id))),
            byId,
            removed('albums')
        ),
        mergeMissing(
            library.artists,
            local.favorites_artists.map((artist) => repair.item('artist', artist)),
            byId,
            removed('artists')
        ),
        mergeMissing(
            library.playlists,
            local.favorites_playlists,
            (p) => favoriteKey('playlist', p),
            removed('playlists')
        ),
        mergeMissing(library.mixes, local.favorites_mixes, byId, removed('mixes')),
    ].some(Boolean);
    const userPlaylists = Object.fromEntries(
        Object.entries(cloud.userPlaylists).map(([id, playlist]) => [id, repair.playlist(playlist)])
    );
    const userFolders = { ...cloud.userFolders };
    const playlistsChanged = [
        Object.entries(userPlaylists).some(([id, playlist]) => playlist !== cloud.userPlaylists[id]),
        mergeMissing(userPlaylists, ownPlaylists.map(repair.playlist), byId, removed('userPlaylists')),
    ].some(Boolean);
    const foldersChanged = mergeMissing(userFolders, local.user_folders, byId, removed('userFolders'));
    const history = mergeHistory(cloud.history, local.history_tracks).map((entry) => repair.item('track', entry));
    const historyChanged = JSON.stringify(history) !== JSON.stringify(cloud.history);

    const changed = libraryChanged || playlistsChanged || foldersChanged || historyChanged;
    const record = changed ? await patchCloudRecord({ library, userPlaylists, userFolders, history }) : cloud;
    await loadRecord(record, signal);
};

interface LegacyStatus {
    status?: string;
}

const LEGACY_POLL_MS = 5000;
const LEGACY_MAX_POLLS = 720;
const migrating = new WeakSet<AbortSignal>();

const legacyStatus = (method: 'GET' | 'POST', signal: AbortSignal): Promise<LegacyStatus | null> =>
    dataApi<LegacyStatus>('/api/sync/legacy', { method, signal }).catch(() => null);

const migrateLegacyIds = async (signal: AbortSignal): Promise<void> => {
    if (migrating.has(signal) || hasCustomDatabase()) return;
    migrating.add(signal);
    try {
        let state = await legacyStatus('POST', signal);
        if (state?.status !== 'running') return;
        for (let i = 0; i < LEGACY_MAX_POLLS && state?.status === 'running'; i++) {
            await delay(LEGACY_POLL_MS, signal);
            state = (await legacyStatus('GET', signal)) ?? state;
        }
        await syncing.get(signal);
        signal.throwIfAborted();
        await loadRecord(await fetchCloudRecord({ fresh: true }), signal);
    } finally {
        migrating.delete(signal);
    }
};

export const mergeCloudLibrary = (): Promise<void> => {
    const signal = cloudSessionSignal();
    const pending = syncing.get(signal);
    if (pending) return pending;
    const merge = runMerge(signal).finally(() => {
        syncing.delete(signal);
        if (!signal.aborted) void migrateLegacyIds(signal).catch(() => undefined);
    });
    syncing.set(signal, merge);
    return merge;
};

const patchFor = async (change: LibraryChange): Promise<CloudPatch | null> => {
    if (change.type === 'import') {
        if (change.push) await mergeCloudLibrary();
        return null;
    }
    const shared = change.type === 'playlist' && change.playlist.shared !== undefined;
    if (change.type === 'playlist' && change.local && !shared) return null;
    const record = await fetchCloudRecord();
    switch (change.type) {
        case 'favorite': {
            const key = LIBRARY_KEYS[change.kind];
            if (!key) return null;
            const section: Record<string, Stored> = { ...record.library[key] };
            for (const { id, item } of change.updates) {
                if (item) section[id] = encodeFavorite(change.kind, item, item.addedAt);
                else delete section[id];
            }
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
            if (shared && !record.userPlaylists[change.playlist.id]) return null;
            const userPlaylists = { ...record.userPlaylists };
            if (shared || change.action === 'delete') delete userPlaylists[change.playlist.id];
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
    forgetCloudRecord();
    const signal = cloudSessionSignal();
    const report = (error: unknown) => {
        if (!signal.aborted) onError(error);
    };
    let queue = mergeCloudLibrary().catch(report);
    const unsubscribe = onLibraryChange((change) => {
        if (signal.aborted || syncing.has(signal) || change.type === 'pinned') return;
        if (change.type === 'import' && !change.push) return;
        queue = queue
            .then(async () => {
                if (signal.aborted) return;
                const patch = await patchFor(change);
                if (!patch || signal.aborted) return;
                const record = await patchCloudRecord(patch);
                if (!signal.aborted) rememberKnown(record);
            })
            .catch(report);
    });
    return () => {
        unsubscribe();
        if (!signal.aborted) forgetCloudRecord();
    };
};

export const clearCloudData = async (): Promise<void> => {
    const signal = cloudSessionSignal();
    await patchCloudRecord({
        library: { tracks: {}, albums: {}, artists: {}, playlists: {}, mixes: {} },
        history: [],
        userPlaylists: {},
        userFolders: {},
    });
    signal.throwIfAborted();
    forgetKnown();
    forgetCloudRecord();
};
