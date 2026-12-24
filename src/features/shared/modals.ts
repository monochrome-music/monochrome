import { create } from 'zustand';
import type { FolderKind, Id, Track, UserFolder, UserPlaylist } from '@/engine/types';

export type PlaylistForm = { mode: 'create'; tracks: readonly Track[] } | { mode: 'edit'; playlist: UserPlaylist };

interface ModalState {
    addTracks: readonly Track[] | null;
    form: PlaylistForm | null;
    smartForm: { playlist: UserPlaylist | null } | null;
    folderForm: { folder: UserFolder | null; kind: FolderKind } | null;
    collaborate: Id | null;
}

export const useModals = create<ModalState>()(() => ({
    addTracks: null,
    form: null,
    smartForm: null,
    folderForm: null,
    collaborate: null,
}));

export const openAddToPlaylist = (tracks: readonly Track[]): void => useModals.setState({ addTracks: tracks });

export const openCreatePlaylist = (tracks: readonly Track[] = []): void =>
    useModals.setState({ addTracks: null, form: { mode: 'create', tracks } });

export const openEditPlaylist = (playlist: UserPlaylist): void =>
    useModals.setState({ form: { mode: 'edit', playlist } });

export const closeAddToPlaylist = (): void => useModals.setState({ addTracks: null });

export const openSmartPlaylist = (playlist: UserPlaylist | null = null): void =>
    useModals.setState({ smartForm: { playlist } });

export const closeSmartPlaylist = (): void => useModals.setState({ smartForm: null });

export const openCollaborate = (id: Id): void => useModals.setState({ collaborate: id });

export const closeCollaborate = (): void => useModals.setState({ collaborate: null });

export const closePlaylistForm = (): void => useModals.setState({ form: null });

export const openFolderForm = (folder: UserFolder | null = null, kind: FolderKind = 'playlist'): void =>
    useModals.setState({ folderForm: { folder, kind: folder?.kind ?? kind } });

export const closeFolderForm = (): void => useModals.setState({ folderForm: null });
