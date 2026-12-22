import { create } from 'zustand';
import { getFolderHandle, subscribeFolderHandles, type FolderHandleKey } from '@/engine/downloads/settings';

type Folders = Record<FolderHandleKey, string | null>;

const KEYS: FolderHandleKey[] = ['bulk_download_folder_handle', 'local_folder_handle'];

export const useFolders = create<Folders>(() => ({
    bulk_download_folder_handle: null,
    local_folder_handle: null,
}));

subscribeFolderHandles((key, handle) => useFolders.setState({ [key]: handle?.name ?? null }));

export const loadFolders = async (): Promise<void> => {
    await Promise.all(
        KEYS.map(async (key) => {
            const handle = await getFolderHandle(key);
            useFolders.setState({ [key]: handle?.name ?? null });
        })
    );
};
