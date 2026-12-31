import { activeSource, chosenSource, setChosenSource, type SourceKey } from '@/engine/api/source-choice';
import { AutomixController } from '@/engine/automix/controller';
import { audioGraph } from '@/engine/audio/graph';
import { isIos, isWebKitGtk } from '@/engine/audio/platform';
import { subscribeCustomCovers } from '@/engine/covers';
import { getSetting, setSetting, subscribeSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { Quality, Track } from '@/engine/types';
import { PlayerCore } from './core';
import { createCrossfader } from './crossfade-runner';
import { QueueExtension } from './extension';
import { attachListeners } from './listeners';
import { registerMediaSessionHandlers, setMediaMetadata } from './media-session';
import { nativeOutput } from './native';
import { playNext, playPrevious, type Navigation } from './navigation';
import { PauseOnMute } from './pause-on-mute';
import { loadQueue } from './persistence';
import * as edits from './queue-actions';
import type { RepeatMode } from './queue-model';
import { startRadio } from './radio';
import { Recovery } from './recovery';
import { Seeker } from './seeker';

export interface PlayContext {
    artistId?: string | null;
    shuffle?: boolean;
}

const SEEK_STEP_S = 10;

export class Player {
    readonly core = new PlayerCore();
    private readonly recovery = new Recovery(this.core);
    private readonly extension = new QueueExtension(this.core, (tracks) => this.addToQueue(tracks));
    private readonly crossfade = createCrossfader(this.core);
    private readonly seeker = new Seeker(this.core);
    readonly automix = new AutomixController();
    private readonly pauseOnMute = new PauseOnMute(
        {
            isSilent: () => getSetting(SETTINGS.muted) || this.core.userVolume === 0,
            isPaused: () => this.core.active.paused,
            pause: () => this.pause(),
            resume: () => void this.resume(),
        },
        () => getSetting(SETTINGS.pauseOnMute)
    );
    private readonly navigation: Navigation = {
        core: this.core,
        extension: this.extension,
        addToQueue: (tracks) => this.addToQueue(tracks),
    };

    constructor() {
        const core = this.core;
        core.hooks = {
            playNext: () => this.next(),
            recover: () => this.recovery.recoverMidPlay(),
            extendQueue: () => void this.extension.extendArtistIfNeeded(),
            sleepExpired: () => this.pauseOnMute.forget(),
        };
        const muted = getSetting(SETTINGS.muted);
        for (const element of core.elements) element.muted = muted;
        const restored = loadQueue();
        if (restored) {
            core.queue.restore(restored);
            core.restoreTrack();
        }
        attachListeners(core, {
            playNext: () => void this.next(0, true),
            crossfade: (fadeStart) => this.crossfade(fadeStart),
            retryStream: () => void this.recovery.retryStream(),
            registerMediaSession: () => registerMediaSessionHandlers(this),
        });
        subscribeCustomCovers(() => setMediaMetadata(this.core.track));
        if (!isIos) registerMediaSessionHandlers(this);
        core.events.on('play', () => this.pauseOnMute.onPlay());
        core.mix = this.automix;
        this.automix.attach(core);
        core.applyVolume();
        const applySpeed = () => {
            core.applyEffects();
            this.syncPitch();
        };
        const applyVolume = () => core.applyVolume();
        subscribeSetting(SETTINGS.replayGainMode, applyVolume);
        subscribeSetting(SETTINGS.replayGainPreamp, applyVolume);
        subscribeSetting(SETTINGS.exponentialVolume, applyVolume);
        subscribeSetting(SETTINGS.playbackSpeed, applySpeed);
        subscribeSetting(SETTINGS.preservePitch, applySpeed);
        if (isWebKitGtk) this.watchGraphDemand();
        if (nativeOutput.supported) {
            nativeOutput.attach(core.elements, () => core.active);
            nativeOutput.subscribe(() => {
                core.applyVolume();
                core.applyEffects();
                core.notify();
            });
            subscribeSetting(SETTINGS.exclusiveMode, () => this.syncNativeOutput());
            this.syncNativeOutput();
        }
    }

    private watchGraphDemand(): void {
        const sync = () => {
            const { core } = this;
            if (!audioGraph.required || audioGraph.isReady()) return;
            core.ensureGraph();
            if (!audioGraph.isReady()) return;
            core.applyVolume();
            void audioGraph.resume();
            core.applyEffects();
            this.syncPitch();
        };
        subscribeSetting(SETTINGS.monoAudio, sync);
        subscribeSetting(SETTINGS.binaural, sync);
        subscribeSetting(SETTINGS.crossfade, sync);
        subscribeSetting(SETTINGS.automix, sync);
        audioGraph.equalizer.subscribe(sync);
        audioGraph.graphicEq.subscribe(sync);
        audioGraph.onRequest(sync);
    }

    private syncPitch(): void {
        const { core } = this;
        if (!isWebKitGtk || core.loadedPitch === core.wantedPitch) return;
        if (getSetting(SETTINGS.playbackSpeed) !== 1) this.reloadStream();
    }

    private nativeSync: Promise<void> = Promise.resolve();

    private syncNativeOutput(): void {
        this.nativeSync = this.nativeSync.then(() => this.switchNativeOutput()).catch(() => undefined);
    }

    private async switchNativeOutput(): Promise<void> {
        const wanted = () => getSetting(SETTINGS.exclusiveMode);
        if (wanted() === nativeOutput.isEnabled) return;
        if (wanted() && !(await nativeOutput.ready())) return;
        if (wanted() === nativeOutput.isEnabled) return;
        const core = this.core;
        const element = core.active;
        const loaded = !!core.track && !!(element.src || element.currentSrc) && !element.error;
        const position = loaded ? element.currentTime || 0 : core.resumePosition;
        const playing = loaded && !element.paused;
        if (wanted()) nativeOutput.enable();
        else nativeOutput.disable();
        core.applyVolume();
        if (playing) return core.playFromQueue(position);
        core.resumePosition = position;
        core.notify();
    }

    setPlayGate(gate: () => boolean): void {
        this.core.playGate = gate;
    }

    get radioEnabled(): boolean {
        return this.extension.radioEnabled;
    }

    get radioLoading(): boolean {
        return this.extension.radioLoading;
    }

    async playTracks(tracks: readonly Track[], startIndex = 0, context: PlayContext = {}): Promise<void> {
        if (!tracks.length) return;
        this.core.queue.set(tracks, Math.max(0, Math.min(startIndex, tracks.length - 1)), context.shuffle);
        this.extension.setArtistContext(context.artistId ?? null);
        await this.core.playFromQueue(0);
    }

    async playAt(index: number): Promise<void> {
        const queue = this.core.queue;
        if (index < 0 || index >= queue.active.length) return;
        queue.index = index;
        await this.core.playFromQueue(0);
    }

    async togglePlay(): Promise<void> {
        const core = this.core;
        const element = core.active;
        if (!(element.src || element.currentSrc) || element.error) {
            if (!core.track) return;
            const start = element.error ? (isWebKitGtk ? core.lastPosition : 0) : core.resumePosition;
            core.resumePosition = 0;
            await core.playFromQueue(start);
            return;
        }
        if (element.paused) {
            if (core.staleStream) return core.playFromQueue(element.currentTime);
            void audioGraph.resume();
            await core.safePlay(element).catch(() => core.playFromQueue(0));
            return;
        }
        this.pause();
    }

    pause(): void {
        this.core.active.pause();
        this.core.persistQueue();
    }

    async resume(): Promise<void> {
        if (this.core.active.paused) await this.togglePlay();
    }

    seek(seconds: number, { resume = false } = {}): void {
        this.seeker.seek(seconds, resume);
    }

    seekBy(seconds: number = SEEK_STEP_S): void {
        this.seek((this.core.active.currentTime || 0) + seconds);
    }

    next(depth = 0, gesture = false): Promise<void> {
        return playNext(this.navigation, depth, gesture);
    }

    prev(depth = 0): void {
        playPrevious(this.core, depth);
    }

    setVolume(volume: number): void {
        const value = Math.max(0, Math.min(1, volume));
        this.core.userVolume = value;
        setSetting(SETTINGS.volume, value);
        this.core.applyVolume();
        this.core.notify();
        this.pauseOnMute.sync();
    }

    toggleMute(): void {
        this.core.setMuted(!this.core.active.muted);
        this.pauseOnMute.sync();
    }

    chooseSource(track: Track, source: SourceKey | null): void {
        const core = this.core;
        if (chosenSource(track.id) === source && activeSource(track.id) === source) return;
        setChosenSource(track.id, source);
        core.preloader.sourceChanged(track.id);
        if (core.listenRetry?.id === track.id) core.listenRetry = null;
        if (core.track?.id === track.id) this.reloadStream();
        this.automix.dropSource(track.id);
    }

    private reloadStream(): void {
        const core = this.core;
        const element = core.active;
        const loaded = !!(element.src || element.currentSrc) && !element.error;
        if (!loaded && !core.loading) return core.notify();
        const position = element.currentTime || (core.loading ? core.startPosition : 0);
        if (core.loading || !element.paused) return void core.playFromQueue(position);
        core.staleStream = true;
        core.notify();
    }

    setQuality(quality: Quality): void {
        this.core.quality = quality;
        setSetting(SETTINGS.playbackQuality, quality);
        this.core.notify();
    }

    cycleRepeat(): RepeatMode {
        const mode = this.core.queue.cycleRepeat();
        this.core.persistQueue();
        return mode;
    }

    toggleShuffle(): void {
        this.core.queue.toggleShuffle();
        this.core.persistQueue();
        this.core.preloader.request();
    }

    addToQueue(tracks: readonly Track[]): Promise<void> {
        return edits.addToQueue(this.core, tracks);
    }

    addNext(tracks: readonly Track[]): void {
        edits.addNext(this.core, tracks);
    }

    removeFromQueue(index: number): Promise<void> {
        return edits.removeFromQueue(this.core, index);
    }

    moveInQueue(from: number, to: number): void {
        edits.moveInQueue(this.core, from, to);
    }

    clearQueue(): void {
        edits.clearQueue(this.core);
    }

    enableRadio(seeds: readonly Track[] = []): Promise<void> {
        return startRadio(
            this.core,
            this.extension,
            seeds,
            (tracks) => this.playTracks(tracks, 0),
            async () => {
                if (!this.core.loading) await this.resume();
            }
        );
    }

    disableRadio(): void {
        if (this.extension.radioEnabled) this.extension.disableRadio();
    }

    setSleepTimer(minutes: number | 'track' | null): void {
        if (minutes === null) this.core.sleep.clear();
        else this.core.sleep.set(minutes);
    }

    setArtistContext(artistId: string | null): void {
        this.extension.setArtistContext(artistId);
    }
}

let instance: Player | null = null;

export const getPlayer = (): Player => (instance ??= new Player());
