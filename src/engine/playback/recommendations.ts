import { recommendedTracks } from '@/engine/api/recommendations/recs';
import { getArtist } from '@/engine/api/catalog';
import { getFavorites } from '@/engine/storage/favorites';
import { getHistory } from '@/engine/storage/history';
import { getPlaylists } from '@/engine/storage/playlists';
import { adaptiveQueueSeeds, refineRecommendations, smartSeeds, type SeedSources } from '@/engine/listening/smart';
import type { Track } from '@/engine/types';
import { shuffled } from '@/lib/random';

const RECENT_LIMIT = 100;

const uniqueById = (tracks: readonly Track[]): Track[] => {
    const seen = new Set<string>();
    return tracks.filter((t) => !seen.has(t.id) && !!seen.add(t.id));
};

export class RecentlyPlayed {
    private ids: string[] = [];

    add(id: string): void {
        this.ids = [...this.ids.filter((x) => x !== id), id].slice(-RECENT_LIMIT);
    }

    list(): readonly string[] {
        return this.ids;
    }
}

interface Library extends SeedSources {
    playlists: readonly (readonly Track[])[];
}

const loadLibrary = async (): Promise<Library> => {
    const [favorites, playlists, history] = await Promise.all([
        getFavorites('track'),
        getPlaylists({ includeTracks: true }),
        getHistory(),
    ]);
    return {
        favoriteTracks: favorites,
        playlists: playlists.map((p) => p.tracks),
        playlistTracks: playlists.flatMap((p) => p.tracks),
        history: history.map((e) => e.track),
    };
};

const knownTrackIds = (sources: SeedSources, extra: Iterable<string>): Set<string> =>
    new Set([
        ...sources.favoriteTracks.map((t) => t.id),
        ...sources.playlistTracks.map((t) => t.id),
        ...sources.history.map((t) => t.id),
        ...extra,
    ]);

const recommend = async (seeds: readonly Track[], known: Set<string>, queued: readonly Track[]): Promise<Track[]> => {
    const excluded = new Set([...known, ...seeds.map((t) => t.id), ...queued.map((t) => t.id)]);
    const recs = await recommendedTracks([...seeds], { limit: 20 }).catch(() => []);
    return refineRecommendations(uniqueById(recs).filter((t) => !excluded.has(t.id)));
};

const basicRadioSeeds = (sources: Library): Track[] => {
    const frequency = new Map<string, number>();
    for (const track of sources.history) frequency.set(track.id, (frequency.get(track.id) ?? 0) + 1);
    const fromHistory = uniqueById(sources.history)
        .sort((a, b) => (frequency.get(b.id) ?? 0) - (frequency.get(a.id) ?? 0))
        .slice(0, 20);
    const fromPlaylists = sources.playlists.flatMap((tracks) => shuffled(tracks).slice(0, 5));
    return shuffled(uniqueById([...fromHistory, ...sources.favoriteTracks, ...fromPlaylists])).slice(0, 50);
};

export const pickRadioSeeds = async (fallback: Track | null): Promise<Track[]> => {
    try {
        const sources = await loadLibrary();
        const smart = smartSeeds(sources);
        return smart.length ? smart : basicRadioSeeds(sources);
    } catch {
        return fallback ? [fallback] : [];
    }
};

export const fetchRadioTracks = async (
    seeds: readonly Track[],
    queued: readonly Track[],
    recent: readonly string[]
): Promise<Track[]> => {
    if (!seeds.length) return [];
    const picked = shuffled(seeds).slice(0, 5);
    const fresh = await recommend(picked, knownTrackIds(await loadLibrary(), recent), queued);
    return shuffled(fresh).slice(0, 5);
};

export const fetchAutoplayTracks = async (
    queue: readonly Track[],
    index: number,
    current: Track | null,
    recent: readonly string[]
): Promise<Track[]> => {
    const recentQueue = queue.slice(Math.max(0, index - 10), index + 1);
    const sources = await loadLibrary();
    const seeds = adaptiveQueueSeeds(recentQueue, recent, sources);
    if (!seeds.length && current) seeds.push(current);
    if (!seeds.length) return [];
    const known = knownTrackIds(sources, [...recent, ...queue.map((t) => t.id)]);
    return (await recommend(seeds, known, queue)).slice(0, 5);
};

export const fetchArtistPopularTracks = async (artistId: string, queued: readonly Track[]): Promise<Track[]> => {
    const page = await getArtist(artistId);
    const queuedIds = new Set(queued.map((t) => t.id));
    return page.topTracks.filter((t) => !queuedIds.has(t.id));
};
