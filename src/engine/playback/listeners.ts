import { audioGraph } from '@/engine/audio/graph';
import { isIos, isWebKitGtk } from '@/engine/audio/platform';
import { addToHistory } from '@/engine/storage/history';
import { getSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { PlayerCore } from './core';
import { isRetryableMediaError, STALL_TIMEOUT_MS } from './failover';
import { setMediaPlaybackState } from './media-session';
import { savePosition } from './persistence';
import { MIN_LEADING_S } from './silence';

const BUFFERING_DELAY_MS = 350;
const HISTORY_AFTER_S = 10;
const POSITION_SAVE_MS = 3000;

interface ListenerActions {
    playNext(): void;
    crossfade(fadeStart: number): Promise<boolean>;
    retryStream(): void;
    registerMediaSession(): void;
}

const PARK_AFTER_MS = 5000;

export const attachListeners = (core: PlayerCore, actions: ListenerActions): void => {
    let parkTimer: ReturnType<typeof setTimeout> | undefined;
    let historyLoggedId: string | null = null;
    let startedTrackId: string | null = null;
    let lastPositionSave = 0;
    let mediaSessionRegistered = !isIos;

    const persistPosition = () => {
        const element = core.active;
        if (core.track) savePosition(core.track.id, element.currentTime, element.duration);
    };

    const onTimeUpdate = (element: HTMLAudioElement) => {
        if (core.loading) return;
        const { currentTime, duration } = element;
        core.notePosition(currentTime);
        const holding = core.mix.holding();
        const silence = core.silence.enabled && !holding && !core.native ? core.silence.current(core.track) : null;
        if (silence && !core.silence.skipped && silence.leading > MIN_LEADING_S && currentTime < silence.leading) {
            core.silence.skipped = true;
            element.currentTime = silence.leading;
        }
        const trailing = silence?.hasTrailing ? silence.trailingStart : null;
        const crossfade = getSetting(SETTINGS.crossfade) && !core.native;
        if (!holding && duration && crossfade && !core.crossfading && !core.crossfadeUnavailable) {
            const fadeStart = Math.max(0, (trailing ?? duration) - getSetting(SETTINGS.crossfadeDuration));
            if (currentTime >= fadeStart) {
                core.crossfading = true;
                void actions.crossfade(fadeStart).then((done) => {
                    if (done) return;
                    core.crossfading = false;
                    core.crossfadeUnavailable = true;
                    if (element.ended) actions.playNext();
                });
            }
        } else if (trailing !== null && currentTime >= trailing && !core.crossfading) {
            core.crossfading = true;
            actions.playNext();
        }
        const track = core.track;
        if (currentTime >= HISTORY_AFTER_S && track && track.id !== historyLoggedId) {
            historyLoggedId = track.id;
            void addToHistory(track);
        }
        const now = Date.now();
        if (now - lastPositionSave >= POSITION_SAVE_MS) {
            lastPositionSave = now;
            persistPosition();
        }
        core.events.emit('time');
    };

    const attach = (element: HTMLAudioElement) => {
        const isActive = () => core.active === element;
        let bufferTimer: ReturnType<typeof setTimeout> | undefined;
        let stallTimer: ReturnType<typeof setTimeout> | undefined;
        const clearBuffering = () => {
            clearTimeout(bufferTimer);
            if (isActive()) core.setBuffering(false);
        };
        const clearStall = () => {
            clearTimeout(stallTimer);
            stallTimer = undefined;
        };
        const onWaiting = () => {
            if (!isActive()) return;
            clearTimeout(bufferTimer);
            bufferTimer = setTimeout(() => {
                if (isActive() && element.readyState < 3) core.setBuffering(true);
            }, BUFFERING_DELAY_MS);
            if (stallTimer || element.paused) return;
            const stalledAt = element.currentTime;
            stallTimer = setTimeout(() => {
                stallTimer = undefined;
                if (!isActive() || element.paused || !element.src) return;
                if (element.readyState >= 3 || element.currentTime !== stalledAt) return;
                actions.retryStream();
            }, STALL_TIMEOUT_MS);
        };
        const on = (type: string, listener: () => void) => element.addEventListener(type, listener);
        on('waiting', onWaiting);
        on('stalled', onWaiting);
        on('playing', () => {
            clearBuffering();
            clearStall();
            if (!isActive()) return;
            if (!mediaSessionRegistered) {
                mediaSessionRegistered = true;
                actions.registerMediaSession();
            }
            setMediaPlaybackState(true);
            core.updatePosition();
        });
        on('emptied', () => {
            clearBuffering();
            clearStall();
        });
        on('canplay', () => {
            if (isActive()) core.applyEffects();
        });
        on('loadstart', () => {
            if (!isActive()) return;
            audioGraph.lag.refill();
            historyLoggedId = null;
        });
        on('play', () => {
            if (!isActive()) return;
            if (element.readyState < 3) core.setBuffering(true);
            if (!audioGraph.isReady() && !core.native) {
                audioGraph.init(element);
                core.applyVolume();
            }
            void audioGraph.resume();
            if (isWebKitGtk && audioGraph.isReady()) {
                audioGraph.lag.play(performance.now());
                void core.reopenOutput({ onlyIfFrozen: true });
            }
            const track = core.track;
            if (track && track.id !== startedTrackId) {
                startedTrackId = track.id;
                core.events.emit('trackstart', track);
            }
            setMediaPlaybackState(true);
            core.updatePosition();
            core.notify();
            core.events.emit('play');
        });
        on('pause', () => {
            clearBuffering();
            clearStall();
            if (!isActive()) return;
            audioGraph.lag.pause(performance.now());
            if (isWebKitGtk) {
                clearTimeout(parkTimer);
                parkTimer = setTimeout(() => void core.parkOutput(), PARK_AFTER_MS);
            }
            setMediaPlaybackState(false);
            core.updatePosition();
            persistPosition();
            core.notify();
            core.events.emit('pause');
        });
        on('ended', () => {
            clearBuffering();
            if (!isActive() || core.crossfading || core.mix.suppressesEnded(element)) return;
            startedTrackId = null;
            historyLoggedId = null;
            core.events.emit('ended');
            if (core.sleep.consumeTrackEnd()) return;
            actions.playNext();
        });
        on('timeupdate', () => {
            if (stallTimer && element.readyState >= 3) clearStall();
            if (isActive()) onTimeUpdate(element);
        });
        on('seeked', () => {
            if (!isActive()) return;
            audioGraph.lag.refill();
            core.notePosition(element.currentTime);
            persistPosition();
            core.events.emit('seeked', element.currentTime);
        });
        on('loadedmetadata', () => {
            if (!isActive()) return;
            core.updatePosition();
            core.notify();
            core.events.emit('metadata');
        });
        on('durationchange', () => {
            if (isActive()) core.notify();
        });
        on('progress', () => {
            if (isActive()) core.notify();
        });
        on('error', () => {
            clearBuffering();
            if (!isActive() || !element.src) return;
            core.setLoading(false);
            core.events.emit('log', `media error ${element.error?.code ?? '?'} ${element.error?.message ?? ''}`);
            if (isWebKitGtk && core.recoverOutput()) return;
            if (core.track && isRetryableMediaError(element.error?.code)) actions.retryStream();
        });
    };

    core.eachElement(attach);

    document.addEventListener('visibilitychange', () => {
        const playing = !core.active.paused;
        if (document.visibilityState === 'hidden') {
            persistPosition();
            if (playing) void audioGraph.resume();
            return;
        }
        if (playing) {
            core.ensureGraph();
            void audioGraph.resume();
        } else if (core.autoplayBlocked) {
            void core.safePlay();
        }
    });
    window.addEventListener('pagehide', persistPosition);
};
