import type { Track } from '@/engine/types';

export interface TrackSignal {
    playCount: number;
    skipCount: number;
    totalPlayTime: number;
    completionCount: number;
    lastPlayed: number;
    lastSkipped?: number;
    avgCompletionRatio: number;
}

interface ArtistSignal {
    name: string;
    affinity: number;
    playCount: number;
    skipCount: number;
    totalPlayTime: number;
}

export interface ListeningData {
    tracks: Record<string, TrackSignal>;
    artists: Record<string, ArtistSignal>;
    version: number;
}

export interface Play {
    track: Track;
    playTime: number;
    duration: number;
}

interface TopArtist {
    id: string;
    name: string;
    affinity: number;
    playCount: number;
}

const MAX_TRACKS = 2000;
const MAX_ARTISTS = 500;
const SKIP_THRESHOLD_S = 5;
const COMPLETION_RATIO_THRESHOLD = 0.3;
const DISLIKED_AFFINITY = -0.3;
const DISLIKED_LIMIT = 30;

export const emptyListeningData = (): ListeningData => ({ tracks: {}, artists: {}, version: 1 });

const completionRatio = (playTime: number, duration: number): number =>
    duration > 0 ? Math.min(playTime / duration, 1) : 0;

const keepTop = <T>(entries: Record<string, T>, limit: number, rank: (value: T) => number): Record<string, T> => {
    const list = Object.entries(entries);
    if (list.length <= limit) return entries;
    return Object.fromEntries(list.sort((a, b) => rank(b[1]) - rank(a[1])).slice(0, limit));
};

export const trimListeningData = (data: ListeningData): ListeningData => ({
    ...data,
    tracks: keepTop(data.tracks, MAX_TRACKS, (t) => t.lastPlayed),
    artists: keepTop(data.artists, MAX_ARTISTS, (a) => a.affinity),
});

export const recordTrackSignal = (data: ListeningData, play: Play, skipped: boolean, now: number): void => {
    const { playTime, duration } = play;
    const signal = (data.tracks[play.track.id] ??= {
        playCount: 0,
        skipCount: 0,
        totalPlayTime: 0,
        completionCount: 0,
        lastPlayed: 0,
        avgCompletionRatio: 0,
    });
    signal.playCount++;
    signal.totalPlayTime += playTime;
    signal.lastPlayed = now;
    const ratio = completionRatio(playTime, duration);
    signal.avgCompletionRatio = signal.avgCompletionRatio === 0 ? ratio : signal.avgCompletionRatio * 0.8 + ratio * 0.2;
    if (skipped || playTime < SKIP_THRESHOLD_S) {
        signal.skipCount++;
        signal.lastSkipped = now;
    } else if (playTime >= duration * 0.9 || ratio >= 0.9) signal.completionCount++;
};

const affinityWeight = (ratio: number, skipped: boolean): number => {
    if (skipped) return -0.5;
    if (ratio > 0.8) return 1;
    if (ratio > 0.5) return 0.5;
    if (ratio > COMPLETION_RATIO_THRESHOLD) return 0.2;
    return -0.2;
};

export const trackArtistIds = (track: Track): string[] =>
    [track.artist.id, ...track.artists.map((a) => a.id)].filter(Boolean);

export const recordArtistAffinity = (data: ListeningData, play: Play, skipped: boolean): void => {
    const { track, playTime } = play;
    const weight = affinityWeight(completionRatio(playTime, play.duration), skipped);
    for (const id of trackArtistIds(track)) {
        const name = track.artists.find((a) => a.id === id)?.name || track.artist.name;
        const artist = (data.artists[id] ??= { name, affinity: 0, playCount: 0, skipCount: 0, totalPlayTime: 0 });
        artist.affinity = artist.affinity * 0.9 + weight;
        artist.playCount++;
        artist.totalPlayTime += playTime;
        if (skipped) artist.skipCount++;
        if (name) artist.name = name;
    }
};

export const trackScore = (signal: TrackSignal | undefined): number => {
    if (!signal) return 0;
    const skipRate = signal.playCount > 0 ? signal.skipCount / signal.playCount : 0;
    const completionRate = signal.playCount > 0 ? signal.completionCount / signal.playCount : 0;
    return signal.avgCompletionRatio * 2 + completionRate * 3 - skipRate * 4 + Math.log2(signal.playCount + 1) * 0.5;
};

export const topArtists = (data: ListeningData, limit: number): TopArtist[] =>
    Object.entries(data.artists)
        .filter(([, a]) => a.playCount >= 2)
        .sort((a, b) => b[1].affinity - a[1].affinity)
        .slice(0, limit)
        .map(([id, a]) => ({ id, name: a.name, affinity: a.affinity, playCount: a.playCount }));

export const dislikedArtistIds = (data: ListeningData): Set<string> =>
    new Set(
        Object.entries(data.artists)
            .filter(([, a]) => a.playCount >= 2 && a.affinity < DISLIKED_AFFINITY)
            .sort((a, b) => a[1].affinity - b[1].affinity)
            .slice(0, DISLIKED_LIMIT)
            .map(([id]) => id)
    );

const skipRate = (signal: TrackSignal): number => signal.skipCount / signal.playCount;

export const frequentlySkippedIds = (data: ListeningData, limit: number): Set<string> =>
    new Set(
        Object.entries(data.tracks)
            .filter(([, t]) => t.playCount >= 2 && skipRate(t) > 0.5)
            .sort((a, b) => skipRate(b[1]) - skipRate(a[1]))
            .slice(0, limit)
            .map(([id]) => id)
    );

export const shortPlayIds = (data: ListeningData, limit: number): Set<string> =>
    new Set(
        Object.entries(data.tracks)
            .filter(([, t]) => t.playCount >= 2 && t.avgCompletionRatio < COMPLETION_RATIO_THRESHOLD)
            .sort((a, b) => a[1].avgCompletionRatio - b[1].avgCompletionRatio)
            .slice(0, limit)
            .map(([id]) => id)
    );
