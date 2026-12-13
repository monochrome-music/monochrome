import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { servedLabel } from '@/engine/api/probe';
import type { PlayerCore } from '@/engine/playback/core';
import { getPlayer, type PlayContext } from '@/engine/playback/player';
import type { RepeatMode } from '@/engine/playback/queue-model';
import type { SleepTimerState } from '@/engine/playback/sleep-timer';
import type { Quality, StreamProbe, Track } from '@/engine/types';

type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

interface PlaybackPosition {
    position: number;
    duration: number;
}

interface PlayerState {
    track: Track | null;
    status: PlayerStatus;
    buffering: boolean;
    duration: number;
    buffered: number;
    volume: number;
    muted: boolean;
    repeat: RepeatMode;
    shuffle: boolean;
    quality: Quality;
    served: StreamProbe | null;
    servedLabel: string;
    error: string | null;
    autoplayBlocked: boolean;
    radio: boolean;
    radioLoading: boolean;
    sleepTimer: SleepTimerState;
    playTracks: (tracks: readonly Track[], startIndex?: number, context?: PlayContext) => Promise<void>;
    playTrack: (track: Track, context?: PlayContext) => Promise<void>;
    togglePlay: () => Promise<void>;
    pause: () => void;
    next: () => Promise<void>;
    prev: () => void;
    seek: (seconds: number) => void;
    seekBy: (seconds: number) => void;
    setVolume: (volume: number) => void;
    toggleMute: () => void;
    cycleRepeat: () => void;
    toggleShuffle: () => void;
    setQuality: (quality: Quality) => void;
    setSleepTimer: (minutes: number | 'track' | null) => void;
    enableRadio: (seeds?: readonly Track[]) => Promise<void>;
    disableRadio: () => void;
    setArtistContext: (artistId: string | null) => void;
}

const bufferedEnd = (element: HTMLMediaElement): number => {
    const ranges = element.buffered;
    const time = element.currentTime;
    for (let i = 0; i < ranges.length; i++) {
        if (ranges.start(i) <= time && time <= ranges.end(i)) return ranges.end(i);
    }
    return ranges.length ? ranges.end(ranges.length - 1) : 0;
};

const finiteDuration = (element: HTMLMediaElement, track: Track | null): number =>
    Number.isFinite(element.duration) && element.duration > 0 ? element.duration : (track?.duration ?? 0);

const statusOf = (core: PlayerCore): PlayerStatus => {
    if (core.error) return 'error';
    if (core.loading) return 'loading';
    if (!core.track) return 'idle';
    return core.active.paused ? 'paused' : 'playing';
};

const readEngine = () => {
    const player = getPlayer();
    const core = player.core;
    const element = core.active;
    return {
        track: core.track,
        status: statusOf(core),
        buffering: core.buffering,
        duration: finiteDuration(element, core.track),
        buffered: bufferedEnd(element),
        volume: core.userVolume,
        muted: element.muted,
        repeat: core.queue.repeat,
        shuffle: core.queue.shuffle,
        quality: core.quality,
        served: core.stream?.probe ?? null,
        servedLabel: servedLabel(core.stream?.probe ?? null),
        error: core.error,
        autoplayBlocked: core.autoplayBlocked,
        radio: player.radioEnabled,
        radioLoading: player.radioLoading,
        sleepTimer: core.sleep.state,
    };
};

export const usePlayer = create<PlayerState>()(() => ({
    track: null,
    status: 'idle',
    buffering: false,
    duration: 0,
    buffered: 0,
    volume: 0.7,
    muted: false,
    repeat: 0,
    shuffle: false,
    quality: 'LOSSLESS',
    served: null,
    servedLabel: '',
    error: null,
    autoplayBlocked: false,
    radio: false,
    radioLoading: false,
    sleepTimer: { mode: 'off', endsAt: null },
    playTracks: (tracks, startIndex = 0, context) => getPlayer().playTracks(tracks, startIndex, context),
    playTrack: (track, context) => getPlayer().playTracks([track], 0, context),
    togglePlay: () => getPlayer().togglePlay(),
    pause: () => getPlayer().pause(),
    next: () => getPlayer().next(),
    prev: () => getPlayer().prev(),
    seek: (seconds) => getPlayer().seek(seconds),
    seekBy: (seconds) => getPlayer().seekBy(seconds),
    setVolume: (volume) => getPlayer().setVolume(volume),
    toggleMute: () => getPlayer().toggleMute(),
    cycleRepeat: () => void getPlayer().cycleRepeat(),
    toggleShuffle: () => getPlayer().toggleShuffle(),
    setQuality: (quality) => getPlayer().setQuality(quality),
    setSleepTimer: (minutes) => getPlayer().setSleepTimer(minutes),
    enableRadio: (seeds) => getPlayer().enableRadio(seeds),
    disableRadio: () => getPlayer().disableRadio(),
    setArtistContext: (artistId) => getPlayer().setArtistContext(artistId),
}));

let position: PlaybackPosition = { position: 0, duration: 0 };
const positionListeners = new Set<() => void>();
let frame: number | null = null;

const flushPosition = () => {
    frame = null;
    const core = getPlayer().core;
    const next = { position: core.active.currentTime || 0, duration: finiteDuration(core.active, core.track) };
    if (next.position === position.position && next.duration === position.duration) return;
    position = next;
    for (const listener of positionListeners) listener();
};

const schedulePosition = () => {
    frame ??= requestAnimationFrame(flushPosition);
};

const getPlaybackPosition = (): PlaybackPosition => position;

const subscribePlaybackPosition = (listener: () => void): (() => void) => {
    positionListeners.add(listener);
    return () => positionListeners.delete(listener);
};

export const usePlaybackPosition = (): PlaybackPosition =>
    useSyncExternalStore(subscribePlaybackPosition, getPlaybackPosition, getPlaybackPosition);

export const connectPlayerStore = (): (() => void) => {
    const events = getPlayer().core.events;
    const sync = () => {
        usePlayer.setState(readEngine());
        schedulePosition();
    };
    sync();
    const offs = [
        events.on('change', sync),
        events.on('time', schedulePosition),
        events.on('seeked', schedulePosition),
        events.on('play', sync),
        events.on('pause', sync),
    ];
    return () => offs.forEach((off) => off());
};
