import { ContentBlockedError, NoSourceError } from '@/engine/api/errors';
import { reportPlay } from '@/engine/api/listen-source';
import { probeStream, servedLabel } from '@/engine/api/probe';
import type { SessionProblem } from '@/engine/api/session';
import { isRateLimit, noteServed } from '@/engine/api/source-choice';
import { audioGraph } from '@/engine/audio/graph';
import { isDeviceMediaUrl } from '@/engine/audio/media-url';
import { isSafari, isWebKitGtk } from '@/engine/audio/platform';
import { getReplayGainScale, type ReplayGainValues } from '@/engine/audio/replay-gain';
import { shouldHideTrack } from '@/engine/storage/content-blocking';
import { getSetting, setSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { Quality, Track } from '@/engine/types';
import { i18n } from '@/i18n';
import { volumeCurve } from '@/lib/volume';
import { createEmitter } from './emitter';
import { isDuplicateUnavailable, MAX_SKIPS_IN_A_ROW, type MidPlayRecovery } from './failover';
import { setMediaMetadata, setMediaPlaybackState, setMediaPosition } from './media-session';
import { nativeOutput } from './native';
import { loadPosition, saveQueue } from './persistence';
import { Preloader } from './preload';
import { QueueModel, REPEAT } from './queue-model';
import { RecentlyPlayed } from './recommendations';
import { SilenceTracker } from './silence';
import { SleepTimer } from './sleep-timer';
import { loadElement, refreshSession, resetElement, resolveStream, waitForCanPlay, type StreamInfo } from './stream';
import type { PlayerEvents } from './types';

export interface PreparedPlayback {
    element: HTMLAudioElement;
    stream: StreamInfo;
    output?: { disconnect(): void };
    automix?: boolean;
}

export interface VolumeParts {
    curved: number;
    scale: number;
    sleep: number;
}

export interface MixHooks {
    holding(): boolean;
    suppressesEnded(element: HTMLMediaElement): boolean;
    beforeTrackChange(prepared?: PreparedPlayback): void;
    splitVolume(curved: number, scale: number, sleep: number): number | null;
    outputReplaced(): void;
}

interface PlayerHooks {
    playNext(): Promise<void>;
    recover(): boolean;
    extendQueue(): void;
    sleepExpired(): void;
}

interface PlayOptions {
    gesture?: boolean;
    prepared?: PreparedPlayback;
}

const GTK_MIN_RAW_SPEED = 0.8;
const GTK_MAX_RAW_SPEED = 2;
const REPEAT_FAILURE_S = 2;

const createAudio = (): HTMLAudioElement => {
    const element = document.createElement('audio');
    element.crossOrigin = 'anonymous';
    element.preload = 'auto';
    element.hidden = true;
    document.body.appendChild(element);
    return element;
};

const isAutoplayRejection = (error: unknown): boolean =>
    error instanceof Error && (error.name === 'NotAllowedError' || error.name === 'AbortError');

const isRefusal = (error: unknown): boolean =>
    isRateLimit(error) || (error instanceof NoSourceError && error.message === 'Play failed: 401');

export class PlayerCore {
    readonly events = createEmitter<PlayerEvents>();
    readonly elements: [HTMLAudioElement, HTMLAudioElement] = [createAudio(), createAudio()];
    readonly queue = new QueueModel();
    readonly recent = new RecentlyPlayed();
    readonly preloader = new Preloader(this);
    readonly silence = new SilenceTracker();
    readonly sleep = new SleepTimer({
        onFade: () => this.applyVolume(),
        onExpire: () => {
            this.active.pause();
            this.hooks.sleepExpired();
        },
        onChange: () => this.notify(),
    });
    active: HTMLAudioElement = this.elements[0];
    track: Track | null = null;
    stream: StreamInfo | null = null;
    rgValues: ReplayGainValues | null = null;
    sequence = 0;
    loading = false;
    buffering = false;
    error: string | null = null;
    resumePosition = 0;
    startPosition = 0;
    staleStream = false;
    autoplayBlocked = false;
    crossfading = false;
    crossfadeUnavailable = false;
    reported = new Set<string>();
    listenRetry: { id: string; attempt: number; failed: string | null } | null = null;
    midPlayRecovery: MidPlayRecovery | null = null;
    lastUnavailable: { id: string; at: number } | null = null;
    userVolume = getSetting(SETTINGS.volume);
    quality: Quality = getSetting(SETTINGS.playbackQuality);
    hooks: PlayerHooks = {
        playNext: async () => undefined,
        recover: () => false,
        extendQueue: () => undefined,
        sleepExpired: () => undefined,
    };
    playGate: () => boolean = () => true;
    mix: MixHooks = {
        holding: () => false,
        suppressesEnded: () => false,
        beforeTrackChange: () => undefined,
        splitVolume: () => null,
        outputReplaced: () => undefined,
    };
    loadedPitch = true;
    private notifyQueued = false;
    private skips = 0;
    private readonly elementSetups: ((element: HTMLAudioElement) => void)[] = [];
    private position: { id: string; at: number } | null = null;
    private recovered: { id: string; at: number } | null = null;

    get inactive(): HTMLAudioElement {
        return this.elements[0] === this.active ? this.elements[1] : this.elements[0];
    }

    eachElement(setup: (element: HTMLAudioElement) => void): void {
        this.elementSetups.push(setup);
        this.elements.forEach(setup);
    }

    notePosition(at: number): void {
        if (this.track && at > 0) this.position = { id: this.track.id, at };
    }

    get lastPosition(): number {
        return this.active.currentTime || (this.position?.id === this.track?.id ? (this.position?.at ?? 0) : 0);
    }

    private replaceOutput(): void {
        const previous = [...this.elements];
        audioGraph.release();
        this.mix.outputReplaced();
        for (const index of [0, 1] as const) {
            const element = createAudio();
            element.muted = previous[index]?.muted ?? false;
            this.elements[index] = element;
            for (const setup of this.elementSetups) setup(element);
        }
        this.active = this.elements[0];
        for (const element of previous) {
            resetElement(element);
            element.remove();
        }
        this.applyVolume();
    }

    async reopenOutput({ onlyIfFrozen = false } = {}): Promise<void> {
        const { active, sequence, lastPosition } = this;
        const frozen = await audioGraph.isFrozen();
        if (onlyIfFrozen && !frozen) return;
        if (this.active !== active || this.sequence !== sequence || active.paused) return;
        const position = active.currentTime || lastPosition;
        this.events.emit('log', `output reopened at ${position.toFixed(1)}${frozen ? ', context frozen' : ''}`);
        this.replaceOutput();
        return this.playFromQueue(position);
    }

    recoverOutput(): boolean {
        const { track, lastPosition: at, recovered } = this;
        if (!track || !at) return false;
        if (this.active.paused) return !this.loading;
        if (recovered?.id === track.id && Math.abs(recovered.at - at) < REPEAT_FAILURE_S) return false;
        this.recovered = { id: track.id, at };
        void this.reopenOutput();
        return true;
    }

    ensureGraph(): void {
        if (audioGraph.isReady() || this.native) return;
        const { active } = this;
        if (!isWebKitGtk || !active.paused) return audioGraph.init(active);
        if (audioGraph.required && active.src) this.staleStream = true;
    }

    async parkOutput(): Promise<void> {
        const element = this.active;
        const parkable = () =>
            this.active === element && element.paused && !this.loading && !this.crossfading && audioGraph.isReady();
        if (!parkable()) return;
        await audioGraph.isFrozen();
        if (!parkable() || element.error) return;
        const at = element.currentTime;
        this.replaceOutput();
        this.active.currentTime = at;
        this.resumePosition = at;
        this.staleStream = true;
        this.events.emit('log', 'output parked');
        this.notify();
    }

    get wantedPitch(): boolean {
        const pitch = getSetting(SETTINGS.preservePitch);
        if (!isWebKitGtk || pitch) return pitch;
        const speed = getSetting(SETTINGS.playbackSpeed);
        return audioGraph.required || speed < GTK_MIN_RAW_SPEED || speed > GTK_MAX_RAW_SPEED;
    }

    get native(): boolean {
        return nativeOutput.engaged;
    }

    notify(): void {
        if (this.notifyQueued) return;
        this.notifyQueued = true;
        queueMicrotask(() => {
            this.notifyQueued = false;
            this.events.emit('change');
        });
    }

    persistQueue(): void {
        saveQueue(this.queue.snapshot());
        this.notify();
    }

    setLoading(loading: boolean): void {
        this.loading = loading;
        if (!loading) this.buffering = false;
        this.notify();
    }

    setBuffering(buffering: boolean): void {
        if (this.buffering === buffering) return;
        this.buffering = buffering;
        this.notify();
    }

    volumeParts(values: ReplayGainValues | null = this.rgValues): VolumeParts {
        const mode = getSetting(SETTINGS.replayGainMode);
        const scale = this.native
            ? 1
            : getReplayGainScale(values, {
                  mode: mode === 'off' || mode === 'album' ? mode : 'track',
                  preampDb: getSetting(SETTINGS.replayGainPreamp),
              });
        const curved = volumeCurve(this.userVolume, getSetting(SETTINGS.exponentialVolume));
        return { curved, scale, sleep: this.sleep.fadeLevel };
    }

    effectiveVolume(values: ReplayGainValues | null = this.rgValues): number {
        const { curved, scale, sleep } = this.volumeParts(values);
        return Math.max(0, Math.min(1, curved * scale * sleep));
    }

    applyVolume(): void {
        const { curved, scale, sleep } = this.volumeParts();
        const volume = this.mix.splitVolume(curved, scale, sleep) ?? this.effectiveVolume();
        if (nativeOutput.owns(this.active)) {
            audioGraph.setVolume(1);
            this.active.volume = volume;
        } else if (audioGraph.isReady() && !isSafari) {
            this.active.volume = 1;
            audioGraph.setVolume(volume);
        } else {
            audioGraph.setVolume(1);
            this.active.volume = volume;
        }
    }

    applyEffects(element: HTMLMediaElement = this.active): void {
        if (nativeOutput.owns(element)) {
            if (element.playbackRate !== 1) element.playbackRate = 1;
            return;
        }
        const speed = Math.max(0.0625, Math.min(16, getSetting(SETTINGS.playbackSpeed)));
        if (element.playbackRate !== speed) {
            try {
                element.playbackRate = speed;
            } catch {
                element.playbackRate = 1;
            }
        }
        const pitch = this.wantedPitch;
        if (element.preservesPitch === pitch) return;
        element.preservesPitch = pitch;
        if (isWebKitGtk || element.paused || element.readyState < 2) return;
        const { playbackRate, currentTime } = element;
        element.playbackRate = playbackRate === 1 ? 1.001 : 1;
        element.playbackRate = playbackRate;
        element.currentTime = Math.max(0, currentTime - 0.01);
    }

    setMuted(muted: boolean): void {
        setSetting(SETTINGS.muted, muted);
        for (const element of this.elements) element.muted = muted;
        this.notify();
    }

    async safePlay(element: HTMLMediaElement = this.active): Promise<boolean> {
        if (!this.playGate()) return false;
        if (isWebKitGtk && element === this.active && this.staleStream) {
            await this.playFromQueue(this.resumePosition || element.currentTime);
            return !this.autoplayBlocked;
        }
        try {
            await element.play();
            this.autoplayBlocked = false;
            return true;
        } catch (error) {
            if (!isAutoplayRejection(error)) throw error;
            this.autoplayBlocked = true;
            return false;
        }
    }

    isPlayable(track: Track | undefined): boolean {
        return !!track && !track.unavailable && !shouldHideTrack(track);
    }

    restoreTrack(): void {
        this.track = this.queue.current?.track ?? null;
        this.resumePosition = this.track ? loadPosition(this.track.id) : 0;
        setMediaMetadata(this.track);
    }

    refreshServedQuality(stream: StreamInfo): void {
        if (stream.probe || (!stream.listenId && !isDeviceMediaUrl(stream.url))) return;
        void probeStream(stream.url, stream.sourceUrl).then((probe) => {
            if (!probe || this.stream !== stream) return;
            stream.probe = probe;
            if (this.track && stream.source) noteServed(this.track.id, stream.source, servedLabel(probe));
            if (probe.channels) audioGraph.setChannelCount(probe.channels);
            this.notify();
        });
    }

    reportStarted(stream: StreamInfo, started: number): void {
        if (!stream.rid || this.reported.has(stream.rid)) return;
        this.reported.add(stream.rid);
        if (this.reported.size > 200) this.reported.clear();
        reportPlay(stream.rid, { ok: true, ms: Date.now() - started, lossless: stream.quality === 'LOSSLESS' });
    }

    reportUnavailable(track: Track | null, cause?: unknown, session: SessionProblem | null = null): boolean {
        if (!track) return false;
        if (this.midPlayRecovery?.id === track.id && this.hooks.recover()) return true;
        const now = Date.now();
        if (isDuplicateUnavailable(this.lastUnavailable, track.id, now)) return false;
        this.lastUnavailable = { id: track.id, at: now };
        this.error =
            session === 'rejected'
                ? i18n.t('engine.playback.sessionFailed')
                : session === 'limited' || isRateLimit(cause)
                  ? i18n.t('engine.playback.rateLimited')
                  : track.title
                    ? i18n.t('engine.playback.unavailable', { title: track.title })
                    : i18n.t('engine.playback.unavailableUntitled');
        this.notify();
        this.events.emit('unavailable', track, this.error, cause, session);
        return false;
    }

    skipUnavailable(track: Track | null): void {
        const { queue } = this;
        if (!track || this.track !== track || queue.current?.track !== track) return;
        if (!navigator.onLine || !this.playGate() || queue.repeat === REPEAT.ONE) return;
        if (queue.isLast && (queue.repeat !== REPEAT.ALL || queue.active.length < 2)) return;
        if (this.skips >= MAX_SKIPS_IN_A_ROW) {
            this.skips = 0;
            return;
        }
        this.skips++;
        void this.hooks.playNext();
    }

    private nativeHandoff(trackId: string, startTime: number): PreparedPlayback | undefined {
        const element = this.inactive;
        if (startTime > 0 || this.listenRetry?.id === trackId || !this.native || !nativeOutput.owns(element))
            return undefined;
        const stream = this.preloader.get(trackId);
        if (!stream || stream.preloader !== element || !element.src || element.error) return undefined;
        stream.preloader = null;
        resetElement(this.active);
        return { element, stream };
    }

    async playFromQueue(startTime = 0, { gesture = false, prepared: given }: PlayOptions = {}): Promise<void> {
        this.resumePosition = 0;
        this.startPosition = startTime;
        this.staleStream = false;
        const sequence = ++this.sequence;
        const track = this.queue.current?.track;
        if (!track) return;
        if (!this.isPlayable(track)) return this.hooks.playNext();
        const prepared = given ?? this.nativeHandoff(track.id, startTime);
        this.mix.beforeTrackChange(prepared);
        this.error = null;
        this.setLoading(true);
        this.hooks.extendQueue();
        this.persistQueue();
        this.track = track;
        this.silence.load(track);
        this.recent.add(track.id);
        if (prepared) this.active = prepared.element;
        else if (audioGraph.isReady() && !audioGraph.required) this.replaceOutput();
        else resetElement(this.active);
        if (isWebKitGtk && !prepared) this.active.currentTime = 0;
        if (!prepared) this.loadedPitch = this.active.preservesPitch = this.wantedPitch;
        if (isWebKitGtk && !this.native) audioGraph.init(this.active);
        if (audioGraph.isReady()) audioGraph.changeSource(this.active);
        prepared?.output?.disconnect();
        setMediaMetadata(track);
        setMediaPlaybackState(!this.active.paused);
        const current = () => this.sequence === sequence;
        try {
            if (!prepared && gesture && this.preloader.startImmediately(track, startTime, sequence)) return;
            const pending = this.listenRetry?.id === track.id ? this.listenRetry : null;
            const retry = pending?.attempt ?? 0;
            const started = Date.now();
            const cached = retry || prepared ? null : this.preloader.get(track.id);
            const stream =
                prepared?.stream ??
                (cached
                    ? refreshSession(cached)
                    : await resolveStream(track, this.quality, { attempt: retry, failed: pending?.failed ?? null }));
            if (!current()) return;
            this.stream = stream;
            this.crossfading = false;
            this.crossfadeUnavailable = false;
            this.refreshServedQuality(stream);
            this.rgValues = null;
            this.applyVolume();
            if (prepared) {
                this.applyEffects();
                if (this.active.paused && !(await this.safePlay())) return;
                this.notify();
            } else {
                loadElement(this.active, stream.url);
                this.applyEffects();
                if (!stream.listenId && !(await waitForCanPlay(this.active))) return;
                if (!current()) return;
                if (startTime > 0) this.active.currentTime = startTime;
                if (!(await this.safePlay())) return;
            }
            this.skips = 0;
            this.reportStarted(stream, started);
            this.preloader.request();
        } catch (error) {
            if (!current()) return;
            if (isAutoplayRejection(error)) {
                this.autoplayBlocked = true;
                return;
            }
            if (error instanceof ContentBlockedError) return this.hooks.playNext();
            const retrying = this.reportUnavailable(track, error);
            if (!retrying && !this.active.error && !isRefusal(error)) this.skipUnavailable(track);
        } finally {
            if (current()) this.setLoading(false);
        }
    }

    async replay(): Promise<void> {
        const element = this.active;
        this.crossfading = false;
        this.crossfadeUnavailable = false;
        this.silence.load(this.track);
        element.currentTime = 0;
        try {
            await this.safePlay();
        } catch {
            if (this.active === element && element.error) await this.playFromQueue();
        }
    }

    get replayable(): boolean {
        const element = this.active;
        return (
            !this.native &&
            !this.loading &&
            !this.staleStream &&
            !!this.stream &&
            !this.stream.listenId &&
            this.track?.id === this.queue.current?.track.id &&
            !!element.src &&
            !element.error &&
            element.readyState >= 1 &&
            Number.isFinite(element.duration)
        );
    }

    updatePosition(): void {
        setMediaPosition(this.active);
    }
}
