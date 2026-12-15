import { create } from 'zustand';
import type { FolderKind, Track, UserFolder, UserPlaylist } from '@/engine/types';

export type PlaylistForm = { mode: 'create'; tracks: readonly Track[] } | { mode: 'edit'; playlist: UserPlaylist };

interface ModalState {
    addTracks: readonly Track[] | null;
    form: PlaylistForm | null;
    folderForm: { folder: UserFolder | null; kind: FolderKind } | null;
}

export const useModals = create<ModalState>()(() => ({ addTracks: null, form: null, folderForm: null }));

export const openAddToPlaylist = (tracks: readonly Track[]): void => useModals.setState({ addTracks: tracks });

export const openCreatePlaylist = (tracks: readonly Track[] = []): void =>
    useModals.setState({ addTracks: null, form: { mode: 'create', tracks } });

export const openEditPlaylist = (playlist: UserPlaylist): void =>
    useModals.setState({ form: { mode: 'edit', playlist } });

export const closeAddToPlaylist = (): void => useModals.setState({ addTracks: null });

export const closePlaylistForm = (): void => useModals.setState({ form: null });

export const openFolderForm = (folder: UserFolder | null = null, kind: FolderKind = 'playlist'): void =>
    useModals.setState({ folderForm: { folder, kind: folder?.kind ?? kind } });

export const closeFolderForm = (): void => useModals.setState({ folderForm: null });
