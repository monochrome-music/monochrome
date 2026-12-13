import { getPlaylists } from '@/engine/storage/playlists';
import { useLibrary } from '@/stores/library';
import type { UserLibrary } from './personalize';

export const loadUserLibrary = async (): Promise<UserLibrary> => {
    const { favorites, favoriteIds, history } = useLibrary.getState();
    const playlists = await getPlaylists({ includeTracks: true });
    return {
        playlistTracks: playlists.flatMap((playlist) => playlist.tracks),
        favoriteTracks: favorites.track,
        history: history.map((entry) => entry.track),
        favoriteAlbumIds: favoriteIds.album,
        favoriteArtistIds: favoriteIds.artist,
    };
};

export const useHasActivity = (): boolean | null =>
    useLibrary((state) =>
        state.loaded ? state.history.length > 0 || state.favorites.track.length > 0 || state.playlists.length > 0 : null
    );
