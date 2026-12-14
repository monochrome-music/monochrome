import { create } from 'zustand';
import { filterTracks } from '@/engine/storage/content-blocking';
import type { Track } from '@/engine/types';
import { i18n } from '@/i18n';
import { usePlayer } from '@/stores/player';
import { toast } from '@/ui';

export interface PlaySource {
    key: string;
    artistId?: string | null;
}

interface SourceState {
    key: string | null;
    trackIds: ReadonlySet<string>;
}

const useSource = create<SourceState>()(() => ({ key: null, trackIds: new Set() }));

export const playTracksFrom = async (
    tracks: readonly Track[],
    index = 0,
    source?: PlaySource,
    shuffle = false
): Promise<void> => {
    const start = tracks[index];
    const playable = filterTracks(tracks.filter((track) => !track.unavailable));
    if (!playable.length) {
        toast.warning(i18n.t('shared.actions.nothingToPlay'));
        return;
    }
    const startIndex = shuffle
        ? Math.floor(Math.random() * playable.length)
        : Math.max(0, start ? playable.indexOf(start) : 0);
    useSource.setState({ key: source?.key ?? null, trackIds: new Set(playable.map((track) => track.id)) });
    const player = usePlayer.getState();
    if (shuffle && !player.shuffle) player.toggleShuffle();
    await player.playTracks(playable, startIndex, { artistId: source?.artistId ?? null });
};

export const useSourceActive = (key: string | null | undefined): boolean => {
    const trackId = usePlayer((state) => state.track?.id ?? null);
    return useSource((state) => !!key && state.key === key && !!trackId && state.trackIds.has(trackId));
};
