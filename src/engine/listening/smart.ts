import { getSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { Track } from '@/engine/types';
import { shuffled } from '@/lib/random';
import {
    dislikedArtistIds,
    frequentlySkippedIds,
    shortPlayIds,
    topArtists,
    trackArtistIds,
    trackScore,
    type TrackSignal,
} from './data';
import { getListeningData } from './store';

export interface SeedSources {
    favoriteTracks: readonly Track[];
    playlistTracks: readonly Track[];
    history: readonly Track[];
}

const FILTER_LIMIT = 100;
const RANK_SKIP_LIMIT = 50;
const TOP_ARTIST_LIMIT = 30;
const ADAPTIVE_POOL = 20;

const signalOf = (id: string): TrackSignal | undefined => getListeningData().tracks[id];

const byArtistIn = (track: Track, ids: ReadonlySet<string>): boolean => trackArtistIds(track).some((id) => ids.has(id));

const completionBonus = (signal: TrackSignal | undefined): number => {
    if (!signal) return 0;
    if (signal.avgCompletionRatio > 0.8) return 2;
    if (signal.avgCompletionRatio > 0.5) return 1;
    if (signal.avgCompletionRatio < 0.2 && signal.playCount >= 2) return -3;
    return 0;
};

const isAbandoned = (signal: TrackSignal | undefined): boolean =>
    !!signal && signal.playCount >= 3 && signal.avgCompletionRatio < 0.2;

export const smartSeeds = (sources: SeedSources, count = 50): Track[] => {
    const scored = new Map<string, { score: number; track: Track }>();
    const add = (tracks: readonly Track[], weight: number) => {
        for (const track of tracks) {
            const signal = signalOf(track.id);
            const score = weight + trackScore(signal) + completionBonus(signal);
            const existing = scored.get(track.id);
            if (existing) {
                existing.score += score;
                existing.track = track;
            } else {
                scored.set(track.id, { score, track });
            }
        }
    };
    add(sources.favoriteTracks, 3);
    add(sources.playlistTracks, 2);
    add(sources.history, 1);
    const disliked = dislikedArtistIds(getListeningData());
    const seeds = [...scored.values()]
        .sort((a, b) => b.score - a.score)
        .filter(({ track }) => !byArtistIn(track, disliked) && !isAbandoned(signalOf(track.id)))
        .slice(0, count)
        .map(({ track }) => track);
    return shuffled(seeds);
};

const filterRecommendations = (tracks: readonly Track[]): Track[] => {
    const data = getListeningData();
    const disliked = dislikedArtistIds(data);
    const skipped = frequentlySkippedIds(data, FILTER_LIMIT);
    const shortPlay = shortPlayIds(data, FILTER_LIMIT);
    return tracks.filter((t) => !skipped.has(t.id) && !shortPlay.has(t.id) && !byArtistIn(t, disliked));
};

const rankRecommendations = (tracks: readonly Track[]): Track[] => {
    const data = getListeningData();
    const disliked = dislikedArtistIds(data);
    const top = new Map(topArtists(data, TOP_ARTIST_LIMIT).map((a) => [a.id, a.affinity]));
    const skipped = frequentlySkippedIds(data, RANK_SKIP_LIMIT);
    const score = (track: Track): number => {
        const affinity = top.get(track.artist.id);
        let total = affinity === undefined ? 0 : Math.min(affinity * 2, 5);
        if (track.artists.some((a) => top.has(a.id))) total += 1;
        if (byArtistIn(track, disliked)) total -= 5;
        if (skipped.has(track.id)) total -= 3;
        return total;
    };
    return tracks
        .map((track) => ({ track, score: score(track) }))
        .sort((a, b) => b.score - a.score)
        .map(({ track }) => track);
};

export const refineRecommendations = (tracks: readonly Track[]): Track[] =>
    getSetting(SETTINGS.smartRecommendations) ? rankRecommendations(filterRecommendations(tracks)) : [...tracks];

export const adaptiveQueueSeeds = (
    queue: readonly Track[],
    recentIds: readonly string[],
    sources: SeedSources,
    count = 5
): Track[] => {
    const recent = new Set(recentIds);
    const disliked = dislikedArtistIds(getListeningData());
    const best = queue
        .filter((track) => !recent.has(track.id) && !byArtistIn(track, disliked))
        .map((track) => ({ track, score: signalOf(track.id)?.avgCompletionRatio ?? 0.5 }))
        .sort((a, b) => b.score - a.score)
        .slice(0, Math.ceil(count / 2))
        .map(({ track }) => track);
    const chosen = new Set(best.map((t) => t.id));
    const extra = smartSeeds(sources, ADAPTIVE_POOL).filter((t) => !recent.has(t.id) && !chosen.has(t.id));
    return [...best, ...extra].slice(0, count);
};
