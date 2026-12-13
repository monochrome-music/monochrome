import { getPlaylists } from '@/engine/storage/playlists';
import type { Track } from '@/engine/types';
import { useQuery, type QueryResult } from '@/features/shared';
import { useLibrary } from '@/stores/library';

export const usePlaylistTracks = (): QueryResult<Track[]> => {
    const version = useLibrary(
        (state) => `${state.playlists.length}:${Math.max(0, ...state.playlists.map((playlist) => playlist.updatedAt))}`
    );
    return useQuery(`library-playlist-tracks:${version}`, async () =>
        (await getPlaylists({ includeTracks: true })).flatMap((playlist) => playlist.tracks)
    );
};
