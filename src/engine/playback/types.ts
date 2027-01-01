import type { SessionProblem } from '@/engine/api/session';
import type { Track } from '@/engine/types';

export type PlayerEvents = {
    change: [];
    time: [];
    unavailable: [track: Track, message: string, cause: unknown, session: SessionProblem | null];
    trackstart: [track: Track];
    play: [];
    pause: [];
    seeked: [position: number];
    ended: [];
    metadata: [];
    log: [message: string];
};
