import type { Track } from '@/engine/types';

export const filterTracksByQuery = (tracks: readonly Track[], query: string): readonly Track[] => {
    const needle = query.trim().toLowerCase();
    if (!needle) return tracks;
    return tracks.filter((track) =>
        [track.title, track.artist.name, track.album?.title ?? ''].some((field) => field.toLowerCase().includes(needle))
    );
};
