import type { Track } from '@/engine/types';
import { i18n } from '@/i18n';
import { isAbortError } from '@/lib/async';
import { errorMessage } from '@/lib/error';
import { usePlayer } from '@/stores/player';
import { toast } from '@/ui';
import { playTracksFrom, useSourceActive, type PlaySource } from './playSource';

export type TrackLoader = () => Promise<readonly Track[]> | readonly Track[];

export interface PlayCollection {
    active: boolean;
    playing: boolean;
    play: (shuffle?: boolean) => Promise<void>;
    toggle: () => void;
}

export const playCollection = async (load: TrackLoader, source: PlaySource, shuffle = false): Promise<void> => {
    try {
        await playTracksFrom(await load(), 0, source, shuffle);
    } catch (error) {
        if (!isAbortError(error))
            toast.error(i18n.t('shared.actions.playFailed'), { description: errorMessage(error) });
    }
};

export function usePlayCollection(source: PlaySource, load: TrackLoader): PlayCollection {
    const active = useSourceActive(source.key);
    const playing = usePlayer((state) => state.status === 'playing' || state.status === 'loading');
    const play = (shuffle = false) => playCollection(load, source, shuffle);
    return {
        active,
        playing: active && playing,
        play,
        toggle: () => void (active ? usePlayer.getState().togglePlay() : play()),
    };
}
