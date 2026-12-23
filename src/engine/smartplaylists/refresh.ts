import { getListeningData } from '../listening/store';
import { getFavorites } from '../storage/favorites';
import { getHistory } from '../storage/history';
import { getPlaylists, saveSmartTracks } from '../storage/playlists';
import type { Track, UserPlaylist } from '../types';
import { evaluate, isSupported, type Candidate } from './rules';

export const loadCandidates = async (): Promise<Candidate[]> => {
    const [liked, playlists, history] = await Promise.all([
        getFavorites('track'),
        getPlaylists({ includeTracks: true }),
        getHistory(),
    ]);
    const signals = getListeningData().tracks;
    const found = new Map<string, Candidate>();
    const add = (track: Track): Candidate => {
        const known = found.get(track.id);
        if (known) return known;
        const signal = signals[track.id];
        const skips = signal?.skipCount ?? 0;
        const item: Candidate = {
            track,
            likedAt: 0,
            playedAt: signal?.lastPlayed ?? 0,
            skippedAt: signal?.lastSkipped ?? 0,
            plays: Math.max(0, (signal?.playCount ?? 0) - skips),
            skips,
        };
        found.set(track.id, item);
        return item;
    };
    for (const { addedAt, ...track } of liked) add(track).likedAt = addedAt || 1;
    for (const playlist of playlists) if (!playlist.smart) playlist.tracks.forEach(add);
    for (const { track, timestamp } of history) {
        const item = add(track);
        item.playedAt = Math.max(item.playedAt, timestamp);
    }
    return [...found.values()];
};

export const refreshSmartPlaylist = async (playlist: UserPlaylist): Promise<UserPlaylist> => {
    if (!playlist.smart || !isSupported(playlist.smart)) return playlist;
    const tracks = evaluate(playlist.smart, await loadCandidates(), Date.now());
    const same =
        tracks.length === playlist.tracks.length && tracks.every((track, i) => track.id === playlist.tracks[i]?.id);
    return same ? playlist : saveSmartTracks(playlist, tracks);
};
