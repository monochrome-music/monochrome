import type { Track } from '@/engine/types';

export type PlayerEvents = {
    change: [];
    time: [];
    unavailable: [track: Track, message: string, cause: unknown];
    trackstart: [track: Track];
    play: [];
    pause: [];
    seeked: [position: number];
    ended: [];
    metadata: [];
    log: [message: string];
};
