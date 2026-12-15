import { i18n } from '@/i18n';
import { uuid } from '@/lib/id';
import type { FolderKind, Id, UserFolder } from '../types';
import { emitLibraryChange } from './events';
import { deleteOne, getAll, getOne, putOne } from './idb';

const STORE = 'user_folders';

type FolderPatch = Partial<Pick<UserFolder, 'name' | 'cover' | 'playlists' | 'albums'>>;

const save = async (folder: UserFolder, action: 'create' | 'update'): Promise<UserFolder> => {
    await putOne(STORE, folder);
    emitLibraryChange({ type: 'folder', action, folder });
    return folder;
};

const getFolder = (id: Id): Promise<UserFolder | undefined> => getOne<UserFolder>(STORE, id);

export const getFolders = async (): Promise<UserFolder[]> =>
    (await getAll<UserFolder>(STORE)).sort((a, b) => b.createdAt - a.createdAt);

export const isAlbumFolder = (folder: UserFolder): boolean => folder.kind === 'album';

export const createFolder = (
    name: string,
    cover: string | null = null,
    kind: FolderKind = 'playlist'
): Promise<UserFolder> => {
    const now = Date.now();
    const base = { id: uuid(), name, cover, playlists: [], createdAt: now, updatedAt: now };
    return save(kind === 'album' ? { ...base, kind, albums: [] } : base, 'create');
};

export const updateFolder = async (id: Id, patch: FolderPatch): Promise<UserFolder> => {
    const folder = await getFolder(id);
    if (!folder) throw new Error(i18n.t('engine.library.folderNotFound'));
    return save({ ...folder, ...patch, updatedAt: Date.now() }, 'update');
};

export const addPlaylistToFolder = async (folderId: Id, playlistId: Id): Promise<UserFolder> => {
    const folder = await getFolder(folderId);
    if (!folder) throw new Error(i18n.t('engine.library.folderNotFound'));
    if (folder.playlists.includes(playlistId)) return folder;
    return updateFolder(folderId, { playlists: [...folder.playlists, playlistId] });
};

export const removePlaylistFromFolder = async (folderId: Id, playlistId: Id): Promise<UserFolder> => {
    const folder = await getFolder(folderId);
    if (!folder) throw new Error(i18n.t('engine.library.folderNotFound'));
    return updateFolder(folderId, { playlists: folder.playlists.filter((id) => id !== playlistId) });
};

export const addAlbumToFolder = async (folderId: Id, albumId: Id): Promise<UserFolder> => {
    const folder = await getFolder(folderId);
    if (!folder) throw new Error(i18n.t('engine.library.folderNotFound'));
    const albums = folder.albums ?? [];
    if (albums.includes(albumId)) return folder;
    return updateFolder(folderId, { albums: [...albums, albumId] });
};

export const removeAlbumFromFolder = async (folderId: Id, albumId: Id): Promise<UserFolder> => {
    const folder = await getFolder(folderId);
    if (!folder) throw new Error(i18n.t('engine.library.folderNotFound'));
    return updateFolder(folderId, { albums: (folder.albums ?? []).filter((id) => id !== albumId) });
};

export const deleteFolder = async (id: Id): Promise<void> => {
    const folder = await getFolder(id);
    await deleteOne(STORE, id);
    if (folder) emitLibraryChange({ type: 'folder', action: 'delete', folder });
};
