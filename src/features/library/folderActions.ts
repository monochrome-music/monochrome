import type { Id, UserFolder } from '@/engine/types';
import { i18n } from '@/i18n';
import { useLibrary } from '@/stores/library';
import { confirm, toast } from '@/ui';

export const folderPath = (id: Id): string => `/folder/${id}`;

export const playlistCount = (count: number): string => i18n.t('common.entities.playlist', { count });

export const albumCount = (count: number): string => i18n.t('common.entities.album', { count });

export const folderCount = (folder: UserFolder): string =>
    folder.kind === 'album' ? albumCount(folder.albums?.length ?? 0) : playlistCount(folder.playlists.length);

export const confirmDeleteFolder = async (folder: UserFolder): Promise<boolean> => {
    const confirmed = await confirm({
        title: i18n.t('library.folder.deleteConfirm.title', { name: folder.name }),
        description: i18n.t(
            folder.kind === 'album'
                ? 'library.albumFolder.deleteDescription'
                : 'library.folder.deleteConfirm.description'
        ),
        confirmLabel: i18n.t('common.actions.delete'),
        danger: true,
    });
    if (!confirmed) return false;
    await useLibrary.getState().deleteFolder(folder.id);
    toast(i18n.t('library.folder.deleted', { name: folder.name }));
    return true;
};
