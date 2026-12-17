import { currentDownloadQuality } from '@/engine/downloads';
import { removeOffline, saveOffline } from '@/engine/offline/library';
import { canSaveOffline } from '@/engine/offline/model';
import { onLibraryChange } from '@/engine/storage/events';
import type { UserPlaylist } from '@/engine/types';
import { useOffline } from '@/stores/offline';

export const playlistCollection = (id: string): string => `userplaylist:${id}`;

const syncPlaylist = async (playlist: UserPlaylist) => {
    const key = playlistCollection(playlist.id);
    const { collections, saved } = useOffline.getState();
    const before = collections.get(key);
    if (!before?.length) return;
    const ids = new Set(playlist.tracks.map((track) => track.id));
    const dropped = before.filter(
        (id) => !ids.has(id) && ![...collections].some(([other, keys]) => other !== key && keys.includes(id))
    );
    const missing = playlist.tracks.some((track) => canSaveOffline(track) && !saved.has(track.id));
    if (missing || dropped.length) {
        await saveOffline(playlist.tracks, { quality: currentDownloadQuality(), collection: key });
    }
    if (dropped.length) await removeOffline(dropped);
};

export const attachOfflinePlaylistSync = (): (() => void) =>
    onLibraryChange((change) => {
        if (change.type === 'playlist' && change.action === 'update') void syncPlaylist(change.playlist);
    });
