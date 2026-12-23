import { getAlbum } from '@/engine/api/catalog';
import { refreshSmartPlaylist } from '@/engine/smartplaylists/refresh';
import { getPlaylist } from '@/engine/storage/playlists';
import type { Album, Track, UserPlaylist } from '@/engine/types';

export const loadAlbumTracks = async (album: Pick<Album, 'id'>): Promise<Track[]> => (await getAlbum(album.id)).tracks;

export const loadUserPlaylistTracks = async (playlist: Pick<UserPlaylist, 'id'>): Promise<Track[]> => {
    const stored = await getPlaylist(playlist.id);
    return stored ? (await refreshSmartPlaylist(stored)).tracks : [];
};
