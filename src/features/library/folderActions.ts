import type { Id, UserFolder } from '@/engine/types';
import { useLibrary } from '@/stores/library';
import { confirm, toast } from '@/ui';

export const folderPath = (id: Id): string => `/folder/${id}`;

export const playlistCount = (count: number): string => `${count} ${count === 1 ? 'playlist' : 'playlists'}`;

export const confirmDeleteFolder = async (folder: UserFolder): Promise<boolean> => {
    const confirmed = await confirm({
        title: `Delete ${folder.name}?`,
        description: 'The folder will be removed. Playlists inside it stay in your library.',
        confirmLabel: 'Delete',
        danger: true,
    });
    if (!confirmed) return false;
    await useLibrary.getState().deleteFolder(folder.id);
    toast(`Deleted ${folder.name}`);
    return true;
};
