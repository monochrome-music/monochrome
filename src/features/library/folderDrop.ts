import type { DragEvent } from 'react';
import type { Id } from '@/engine/types';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { useLibrary } from '@/stores/library';
import { toast } from '@/ui';

export const PLAYLIST_DRAG_TYPE = 'application/x-monochrome-playlist';

export const acceptsPlaylist = (event: DragEvent): boolean => {
    if (!event.dataTransfer.types.includes(PLAYLIST_DRAG_TYPE)) return false;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    return true;
};

export const dropPlaylist = async (event: DragEvent, folderId: Id): Promise<void> => {
    const playlistId = event.dataTransfer.getData(PLAYLIST_DRAG_TYPE);
    if (!playlistId) return;
    event.preventDefault();
    try {
        await useLibrary.getState().addPlaylistToFolder(folderId, playlistId);
        toast.success(i18n.t('library.folder.playlistAdded'));
    } catch (error) {
        toast.error(i18n.t('library.folder.addFailed'), { description: errorMessage(error) });
    }
};
