import { currentDownloadQuality } from '@/engine/downloads';
import { removeOffline, removeOfflineCollection, saveOffline } from '@/engine/offline/library';
import { canSaveOffline } from '@/engine/offline/model';
import type { Track } from '@/engine/types';
import { collectionOffline, useOffline } from '@/stores/offline';
import { toast } from '@/ui';

export const toggleOffline = async (tracks: readonly Track[], name: string, collection?: string): Promise<void> => {
    const state = useOffline.getState();
    if (collection && collectionOffline(state, collection)) {
        toast(`Removed ${await removeOfflineCollection(collection)} downloads from ${name}`);
        return;
    }
    const eligible = tracks.filter(canSaveOffline);
    if (!eligible.length) {
        toast.warning('Nothing here can be downloaded for offline listening');
        return;
    }
    const missing = eligible.filter((track) => !state.saved.has(track.id)).length;
    if (!collection && !missing) {
        const removed = await removeOffline(eligible.map((track) => track.id));
        toast(removed === 1 && eligible.length === 1 ? `Removed download: ${name}` : `Removed ${removed} downloads`);
        return;
    }
    if (missing) {
        toast(
            missing === 1 && !collection
                ? `Downloading ${name} for offline`
                : `Downloading ${missing} tracks for offline`
        );
    }
    const result = await saveOffline(eligible, { quality: currentDownloadQuality(), collection });
    if (result.failed) toast.error(`${result.failed} of ${result.failed + result.saved} offline downloads failed`);
    else if (result.saved || collection) {
        toast.success(
            eligible.length === 1
                ? `${name} is available offline`
                : `${name} is available offline (${eligible.length} tracks)`
        );
    }
};
