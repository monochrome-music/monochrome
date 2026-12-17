import { currentDownloadQuality } from '@/engine/downloads';
import { removeOffline, removeOfflineCollection, saveOffline } from '@/engine/offline/library';
import { canSaveOffline } from '@/engine/offline/model';
import type { Track } from '@/engine/types';
import { i18n } from '@/i18n';
import { collectionOffline, useOffline } from '@/stores/offline';
import { toast } from '@/ui';

export const toggleOffline = async (tracks: readonly Track[], name: string, collection?: string): Promise<void> => {
    const state = useOffline.getState();
    const unsaved = tracks.filter((track) => canSaveOffline(track) && !state.saved.has(track.id)).length;
    if (collection && collectionOffline(state, collection) && !unsaved) {
        const count = await removeOfflineCollection(collection);
        toast(i18n.t('shared.offline.removedFromCollection', { count, name }));
        return;
    }
    const eligible = tracks.filter(canSaveOffline);
    if (!eligible.length) {
        toast.warning(i18n.t('shared.offline.nothingEligible'));
        return;
    }
    const missing = eligible.filter((track) => !state.saved.has(track.id)).length;
    if (!collection && !missing) {
        const removed = await removeOffline(eligible.map((track) => track.id));
        toast(
            removed === 1 && eligible.length === 1
                ? i18n.t('shared.offline.removedOne', { name })
                : i18n.t('shared.offline.removed', { count: removed })
        );
        return;
    }
    if (missing) {
        toast(
            missing === 1 && !collection
                ? i18n.t('shared.offline.downloadingOne', { name })
                : i18n.t('shared.offline.downloadingMany', { count: missing })
        );
    }
    const result = await saveOffline(eligible, { quality: currentDownloadQuality(), collection });
    if (result.failed)
        toast.error(i18n.t('shared.offline.failed', { failed: result.failed, total: result.failed + result.saved }));
    else if (result.saved || collection) {
        toast.success(
            eligible.length === 1
                ? i18n.t('shared.offline.available', { name })
                : i18n.t('shared.offline.availableMany', { name, count: eligible.length })
        );
    }
};
