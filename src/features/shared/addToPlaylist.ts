import type { Track, UserPlaylist } from '@/engine/types';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { useLibrary } from '@/stores/library';
import { toast } from '@/ui';

export const addTracksTo = async (playlist: UserPlaylist, tracks: readonly Track[]): Promise<void> => {
    const before = playlist.numberOfTracks;
    let count: number;
    try {
        const updated = await useLibrary.getState().addTracksToPlaylist(playlist.id, tracks);
        count = updated.tracks.length - before;
    } catch (error) {
        toast.error(i18n.t('shared.addToPlaylist.failed', { playlist: playlist.name }), {
            description: errorMessage(error),
        });
        return;
    }
    if (count > 0) toast.success(i18n.t('shared.addToPlaylist.added', { count, playlist: playlist.name }));
    else toast(i18n.t('shared.addToPlaylist.alreadyIn', { playlist: playlist.name }));
};
