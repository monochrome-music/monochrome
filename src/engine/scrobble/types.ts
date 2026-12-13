import type { Track, Unsubscribe } from '../types';

export interface PlaybackEventSource {
    onTrackStart(listener: (track: Track) => void): Unsubscribe;
    onProgress(listener: (positionSec: number, durationSec: number) => void): Unsubscribe;
    onPause(listener: () => void): Unsubscribe;
    onResume(listener: () => void): Unsubscribe;
    onSeek(listener: (positionSec: number) => void): Unsubscribe;
    onEnd(listener: () => void): Unsubscribe;
}

export type ScrobbleServiceId = 'lastfm' | 'librefm' | 'sonosphere' | 'listenbrainz' | 'maloja';

export interface Scrobbler {
    readonly id: ScrobbleServiceId;
    readonly name: string;
    isActive(): boolean;
    lovesOnLike(): boolean;
    nowPlaying(track: Track): Promise<void>;
    scrobble(track: Track, timestamp: number): Promise<void>;
    love(track: Track): Promise<void>;
}
