import type { Track, UserPlaylist } from '@/engine/types';
import { i18n } from '@/i18n';
import { useLibrary } from '@/stores/library';
import { toast } from '@/ui';

export const addTracksTo = async (playlist: UserPlaylist, tracks: readonly Track[]): Promise<void> => {
    const before = playlist.numberOfTracks;
    const updated = await useLibrary.getState().addTracksToPlaylist(playlist.id, tracks);
    const count = updated.tracks.length - before;
    if (count) toast.success(i18n.t('shared.addToPlaylist.added', { count, playlist: playlist.name }));
    else toast(i18n.t('shared.addToPlaylist.alreadyIn', { playlist: playlist.name }));
};
