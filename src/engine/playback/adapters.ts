import type { LyricsTimeEvent, LyricsTimeSource } from '@/engine/lyrics/clock';
import { audioGraph } from '@/engine/audio/graph';
import type { PlaybackController } from '@/engine/party/types';
import type { PlaybackEventSource } from '@/engine/scrobble/types';
import type { Player } from './player';

export const createPlaybackEvents = (player: Player): PlaybackEventSource => {
    const { core } = player;
    const events = core.events;
    return {
        onTrackStart: (listener) => events.on('trackstart', listener),
        onProgress: (listener) =>
            events.on('time', () => listener(core.active.currentTime || 0, core.active.duration || 0)),
        onPause: (listener) => events.on('pause', listener),
        onResume: (listener) => events.on('play', listener),
        onSeek: (listener) => events.on('seeked', listener),
        onEnd: (listener) => events.on('ended', listener),
    };
};

export const createPlaybackController = (player: Player): PlaybackController => {
    const { core } = player;
    return {
        getSnapshot: () => ({
            track: core.track,
            queue: core.queue.active.map((e) => e.track),
            isPlaying: !core.active.paused,
            positionSec: core.active.currentTime || 0,
        }),
        playQueue: async (tracks, index, startSec = 0) => {
            core.queue.set(tracks, index);
            await core.playFromQueue(startSec);
        },
        addToQueue: (track) => void player.addToQueue([track]),
        pause: () => player.pause(),
        resume: () => player.resume(),
        seek: (positionSec) => player.seek(positionSec),
    };
};

export const createLyricsTimeSource = (player: Player): LyricsTimeSource => {
    const { core } = player;
    return {
        currentTime: () =>
            Math.max(0, (core.active.currentTime || 0) - audioGraph.outputLag * core.active.playbackRate),
        paused: () => core.active.paused,
        subscribe: (listener: (event: LyricsTimeEvent) => void) => {
            const offs = [
                core.events.on('time', () => listener('timeupdate')),
                core.events.on('play', () => listener('play')),
                core.events.on('pause', () => listener('pause')),
                core.events.on('seeked', () => listener('seeked')),
            ];
            return () => offs.forEach((off) => off());
        },
    };
};
