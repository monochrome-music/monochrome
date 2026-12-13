import { recommendedTracks } from '@/engine/api/recommendations/recs';
import { refineRecommendations } from '@/engine/listening/smart';
import { filterTracks } from '@/engine/storage/content-blocking';
import type { Track } from '@/engine/types';
import { playTracksFrom } from '@/features/shared';
import { usePlayer } from '@/stores/player';
import { useQueue } from '@/stores/queue';

export const searchRecommendations = (track: Track, recs: readonly Track[]): Track[] => {
    const seen = new Set([track.id]);
    return filterTracks(refineRecommendations(recs.filter((rec) => !seen.has(rec.id) && !!seen.add(rec.id))));
};

export const playFromSearch = async (track: Track): Promise<void> => {
    const recs = recommendedTracks([track], { limit: 20 }).catch(() => []);
    await playTracksFrom([track], 0, { key: `search:${track.id}` });
    const fresh = searchRecommendations(track, await recs);
    if (fresh.length && usePlayer.getState().track?.id === track.id) await useQueue.getState().addToQueue(fresh);
};
