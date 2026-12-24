import { isCurrentSource } from '@/engine/api/source-choice';
import { isOfflineUrlRetired } from '@/engine/offline/library';
import type { Track } from '@/engine/types';
import type { PlayerCore } from './core';
import { isPreloadable, loadElement, resetElement, resolveStream, type StreamInfo } from './stream';

const CHECK_INTERVAL_MS = 2000;
const PRELOAD_WINDOW_S = 45;

export class Preloader {
    private readonly cache = new Map<string, StreamInfo>();
    private pending = false;
    private abort: AbortController | null = null;

    constructor(private readonly core: PlayerCore) {
        setInterval(() => this.check(), CHECK_INTERVAL_MS);
    }

    request(): void {
        this.pending = true;
    }

    get(trackId: string): StreamInfo | null {
        const cached = this.cache.get(trackId);
        if (!cached) return null;
        if (isCurrentSource(trackId, cached.source) && !isOfflineUrlRetired(cached.url)) return cached;
        this.discard(trackId);
        return null;
    }

    store(trackId: string, stream: StreamInfo): void {
        const cached = this.cache.get(trackId);
        if (cached && cached !== stream && cached.preloader && cached.preloader !== stream.preloader) {
            if (cached.preloader !== this.core.active) resetElement(cached.preloader);
        }
        this.cache.set(trackId, stream);
    }

    discard(trackId: string, expected: StreamInfo | null = null): void {
        const cached = this.cache.get(trackId);
        if (!cached || (expected && cached !== expected)) return;
        this.cache.delete(trackId);
        const element = cached.preloader;
        cached.preloader = null;
        if (element && element !== this.core.active) resetElement(element);
    }

    sourceChanged(trackId: string): void {
        this.abort?.abort();
        this.discard(trackId);
        this.request();
    }

    startImmediately(track: Track, startTime: number, sequence: number): boolean {
        const core = this.core;
        const cached = this.get(track.id);
        if (!cached) return false;
        const element = core.active;
        core.stream = cached;
        core.refreshServedQuality(cached);
        core.rgValues = null;
        core.applyVolume();
        const retry = () => {
            if (core.sequence !== sequence || core.track?.id !== track.id) return;
            this.discard(track.id, cached);
            void core.playFromQueue(startTime);
        };
        element.src = cached.url;
        core.applyEffects();
        if (startTime > 0) element.currentTime = startTime;
        void core
            .safePlay(element)
            .then((played) => {
                if (!played) return retry();
                if (core.sequence === sequence && core.track?.id === track.id) this.request();
            })
            .catch(retry);
        return true;
    }

    private check(): void {
        const element = this.core.active;
        if (!this.pending || element.paused) return;
        const duration = element.duration || 0;
        if (duration <= 0 || duration - (element.currentTime || 0) > PRELOAD_WINDOW_S) return;
        this.pending = false;
        void this.preloadNext();
    }

    private async preloadNext(): Promise<void> {
        this.abort?.abort();
        const abort = new AbortController();
        this.abort = abort;
        const core = this.core;
        const track = core.queue.active[core.queue.index + 1]?.track;
        if (!track || this.get(track.id) || !isPreloadable(track)) return;
        try {
            const stream = await resolveStream(track, core.quality, { signal: abort.signal });
            if (abort.signal.aborted) return;
            this.cache.set(track.id, stream);
            if (!stream.crossfadable || stream.url.startsWith('blob:')) return;
            const element = core.inactive;
            loadElement(element, stream.url);
            stream.preloader = element;
        } catch {
            if (!abort.signal.aborted) this.cache.delete(track.id);
        }
    }
}
