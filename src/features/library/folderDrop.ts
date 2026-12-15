import type { DragEvent } from 'react';
import type { UserFolder } from '@/engine/types';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { useLibrary } from '@/stores/library';
import { toast } from '@/ui';

export const PLAYLIST_DRAG_TYPE = 'application/x-monochrome-playlist';
export const ALBUM_DRAG_TYPE = 'application/x-monochrome-album';

const dragType = (folder: UserFolder): string => (folder.kind === 'album' ? ALBUM_DRAG_TYPE : PLAYLIST_DRAG_TYPE);

export const acceptsDrop = (event: DragEvent, folder: UserFolder): boolean => {
    if (!event.dataTransfer.types.includes(dragType(folder))) return false;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    return true;
};

export const dropIntoFolder = async (event: DragEvent, folder: UserFolder): Promise<void> => {
    const id = event.dataTransfer.getData(dragType(folder));
    if (!id) return;
    event.preventDefault();
    const library = useLibrary.getState();
    const album = folder.kind === 'album';
    try {
        if (album) await library.addAlbumToFolder(folder.id, id);
        else await library.addPlaylistToFolder(folder.id, id);
        toast.success(i18n.t(album ? 'library.albumFolder.added' : 'library.folder.playlistAdded'));
    } catch (error) {
        toast.error(i18n.t(album ? 'library.albumFolder.addFailed' : 'library.folder.addFailed'), {
            description: errorMessage(error),
        });
    }
};
