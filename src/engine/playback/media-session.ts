import { imageUrl } from '@/engine/api/images';
import { audioGraph } from '@/engine/audio/graph';
import { isIos } from '@/engine/audio/platform';
import type { Track } from '@/engine/types';
import { i18n } from '@/i18n';
import { getTrackArtists, getTrackTitle } from '@/lib/track';
import type { Player } from './player';

const session = (): MediaSession | null =>
    typeof navigator !== 'undefined' && 'mediaSession' in navigator ? navigator.mediaSession : null;

const setHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler): void => {
    try {
        session()?.setActionHandler(action, handler);
    } catch {
        return;
    }
};

export const registerMediaSessionHandlers = (player: Player): void => {
    const core = player.core;
    setHandler('play', () => {
        if (!audioGraph.isReady()) audioGraph.init(core.active);
        void audioGraph.resume().then(() => core.safePlay().catch(() => player.togglePlay()));
    });
    setHandler('pause', () => player.pause());
    setHandler('previoustrack', () => player.prev());
    setHandler('nexttrack', () => void player.next(0, true));
    if (!isIos) {
        setHandler('seekbackward', (d) => player.seekBy(-(d.seekOffset || 10)));
        setHandler('seekforward', (d) => player.seekBy(d.seekOffset || 10));
    }
    setHandler('seekto', (d) => {
        if (d.seekTime !== undefined) player.seek(d.seekTime);
    });
    setHandler('stop', () => {
        core.active.pause();
        core.active.currentTime = 0;
    });
};

export const setMediaMetadata = (track: Track | null): void => {
    const ms = session();
    if (!ms || typeof MediaMetadata === 'undefined') return;
    if (!track) {
        ms.metadata = null;
        return;
    }
    const cover = track.album?.cover;
    ms.metadata = new MediaMetadata({});
    ms.metadata = new MediaMetadata({
        title: getTrackTitle(track) || i18n.t('engine.unknown.title'),
        artist: getTrackArtists(track) || i18n.t('engine.unknown.artist'),
        album: track.album?.title || i18n.t('engine.unknown.album'),
        artwork: cover ? [{ src: imageUrl(cover, 1280), sizes: '1280x1280', type: 'image/jpeg' }] : [],
    });
};

export const setMediaPlaybackState = (playing: boolean): void => {
    const ms = session();
    if (ms) ms.playbackState = playing ? 'playing' : 'paused';
};

export const setMediaPosition = (element: HTMLMediaElement): void => {
    const ms = session();
    const duration = element.duration;
    if (!ms || !Number.isFinite(duration) || duration <= 0) return;
    try {
        ms.setPositionState({
            duration,
            playbackRate: element.playbackRate || 1,
            position: Math.min(element.currentTime, duration),
        });
    } catch {
        return;
    }
};
