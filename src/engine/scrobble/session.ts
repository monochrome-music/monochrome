import type { Track, Unsubscribe } from '../types';
import { getSetting } from '../storage/settings';
import { SETTINGS } from '../storage/settings-schema';
import type { PlaybackEventSource, Scrobbler, ScrobbleServiceId } from './types';
import { keepUnsent, sendUnsent, worthRetrying } from './unsent';

const MAX_THRESHOLD_SEC = 240;

export const scrobbleThreshold = (durationSec: number, percentage: number): number =>
    Math.min((durationSec || 0) * (percentage / 100), MAX_THRESHOLD_SEC);

type ScrobbleErrorHandler = (service: ScrobbleServiceId, error: unknown) => void;

interface ScrobbleOptions {
    scrobblers: readonly Scrobbler[];
    percentage?: () => number;
    now?: () => number;
    onError?: ScrobbleErrorHandler;
}

export const attachScrobbler = (source: PlaybackEventSource, options: ScrobbleOptions): Unsubscribe => {
    const { scrobblers, percentage = () => getSetting(SETTINGS.lastfmScrobblePercentage), now = Date.now } = options;
    const report = (service: Scrobbler, error: unknown) => options.onError?.(service.id, error);
    let track: Track | null = null;
    let playedMs = 0;
    let resumedAt: number | null = null;
    let scrobbled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const each = (run: (service: Scrobbler) => Promise<void>) => {
        for (const service of scrobblers) {
            if (service.isActive()) run(service).catch((error: unknown) => report(service, error));
        }
    };

    const stopClock = () => {
        clearTimeout(timer);
        timer = undefined;
        if (resumedAt !== null) playedMs += now() - resumedAt;
        resumedAt = null;
    };

    const fire = (current: Track) => {
        timer = undefined;
        if (scrobbled || current !== track) return;
        scrobbled = true;
        const timestamp = Math.floor(now() / 1000);
        each(async (service) => {
            try {
                await service.scrobble(current, timestamp);
            } catch (error) {
                if (worthRetrying(error)) keepUnsent({ service: service.id, track: current, timestamp });
                throw error;
            }
            await sendUnsent(service, now);
        });
    };

    const catchUp = () => {
        for (const service of scrobblers) void sendUnsent(service, now);
    };

    const startClock = (current: Track) => {
        resumedAt = now();
        each((service) => service.nowPlaying(current));
        if (scrobbled) return;
        const remaining = scrobbleThreshold(current.duration, percentage()) * 1000 - playedMs;
        timer = setTimeout(() => fire(current), Math.max(0, remaining));
    };

    const unsubscribers = [
        source.onTrackStart((next) => {
            stopClock();
            track = next;
            playedMs = 0;
            scrobbled = false;
            catchUp();
            startClock(next);
        }),
        source.onPause(stopClock),
        source.onResume(() => {
            if (track && resumedAt === null) startClock(track);
        }),
        source.onEnd(() => {
            stopClock();
            track = null;
        }),
    ];

    catchUp();
    window.addEventListener('online', catchUp);

    return () => {
        window.removeEventListener('online', catchUp);
        stopClock();
        track = null;
        for (const unsubscribe of unsubscribers) unsubscribe();
    };
};

export const loveOnLike = (track: Track, scrobblers: readonly Scrobbler[], onError?: ScrobbleErrorHandler): void => {
    for (const service of scrobblers) {
        if (!service.isActive() || !service.lovesOnLike()) continue;
        service.love(track).catch((error: unknown) => onError?.(service.id, error));
    }
};
