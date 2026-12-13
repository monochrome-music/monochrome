import { useSyncExternalStore } from 'react';
import { getLyricsOffset, setLyricsOffset, syncLyricsClock } from '@/engine/lyrics';
import { createLyricsTimeSource } from '@/engine/playback/adapters';
import { getPlayer } from '@/engine/playback/player';

const listeners = new Set<() => void>();
let offset = { trackId: '', ms: 0 };

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

const currentOffset = (): number => {
    const trackId = getPlayer().core.track?.id ?? '';
    if (trackId !== offset.trackId) offset = { trackId, ms: trackId ? getLyricsOffset(trackId) : 0 };
    return offset.ms;
};

export const attachLyricsClock = (target: { currentTime: number }): (() => void) => {
    const player = getPlayer();
    const stop = syncLyricsClock(createLyricsTimeSource(player), target, currentOffset);
    const unsubscribe = subscribe(() => {
        target.currentTime = player.core.active.currentTime * 1000 - currentOffset();
    });
    return () => {
        stop();
        unsubscribe();
    };
};

export const adjustLyricsOffset = (deltaMs: number | null): void => {
    const trackId = getPlayer().core.track?.id;
    if (!trackId) return;
    const ms = deltaMs === null ? 0 : currentOffset() + deltaMs;
    setLyricsOffset(trackId, ms);
    offset = { trackId, ms };
    listeners.forEach((listener) => listener());
};

export const useLyricsOffset = (): number => useSyncExternalStore(subscribe, currentOffset);
