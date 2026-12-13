import { getAlbum } from '@/engine/api/catalog';
import { getPlaylist } from '@/engine/storage/playlists';
import type { Album, Track, UserPlaylist } from '@/engine/types';

export const loadAlbumTracks = async (album: Pick<Album, 'id'>): Promise<Track[]> => (await getAlbum(album.id)).tracks;

export const loadUserPlaylistTracks = async (playlist: Pick<UserPlaylist, 'id'>): Promise<Track[]> =>
    (await getPlaylist(playlist.id))?.tracks ?? [];
