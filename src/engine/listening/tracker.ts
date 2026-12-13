import type { PlaybackEventSource } from '@/engine/scrobble/types';
import type { Track, Unsubscribe } from '@/engine/types';
import { recordArtistAffinity, recordTrackSignal, type Play } from './data';
import { updateListeningData } from './store';

const MAX_PROGRESS_STEP_S = 5;

interface Session extends Play {
    startedAt: number;
    lastTime: number;
}

export const attachListeningTracker = (source: PlaybackEventSource, now: () => number = Date.now): Unsubscribe => {
    let session: Session | null = null;

    const take = (): Session | null => {
        const current = session;
        session = null;
        return current;
    };

    const skip = () => {
        const play = take();
        if (!play) return;
        updateListeningData((data) => {
            recordTrackSignal(data, play, true, now());
            if (play.playTime > 0) recordArtistAffinity(data, play, true);
        });
    };

    const end = () => {
        const play = take();
        if (!play) return;
        updateListeningData((data) => {
            recordTrackSignal(data, play, false, now());
            recordArtistAffinity(data, { ...play, playTime: play.playTime || (now() - play.startedAt) / 1000 }, false);
        });
    };

    const unload = () => {
        const play = take();
        if (play) updateListeningData((data) => recordTrackSignal(data, play, false, now()));
    };

    const start = (track: Track) => {
        skip();
        session = { track, playTime: 0, duration: track.duration, startedAt: now(), lastTime: 0 };
    };

    const progress = (currentTime: number, duration: number) => {
        if (!session || !duration) return;
        session.duration = duration;
        const delta = currentTime - session.lastTime;
        if (session.lastTime > 0 && delta > 0 && delta < MAX_PROGRESS_STEP_S) session.playTime += delta;
        session.lastTime = currentTime;
    };

    const offs = [source.onTrackStart(start), source.onProgress(progress), source.onEnd(end)];
    window.addEventListener('pagehide', unload);
    return () => {
        offs.forEach((off) => off());
        window.removeEventListener('pagehide', unload);
    };
};
