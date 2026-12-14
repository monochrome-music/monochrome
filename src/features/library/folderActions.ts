import type { Id, UserFolder } from '@/engine/types';
import { i18n } from '@/i18n';
import { useLibrary } from '@/stores/library';
import { confirm, toast } from '@/ui';

export const folderPath = (id: Id): string => `/folder/${id}`;

export const playlistCount = (count: number): string => i18n.t('common.entities.playlist', { count });

export const confirmDeleteFolder = async (folder: UserFolder): Promise<boolean> => {
    const confirmed = await confirm({
        title: i18n.t('library.folder.deleteConfirm.title', { name: folder.name }),
        description: i18n.t('library.folder.deleteConfirm.description'),
        confirmLabel: i18n.t('common.actions.delete'),
        danger: true,
    });
    if (!confirmed) return false;
    await useLibrary.getState().deleteFolder(folder.id);
    toast(i18n.t('library.folder.deleted', { name: folder.name }));
    return true;
};
