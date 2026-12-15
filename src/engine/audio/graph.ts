import { getSetting, subscribeSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import { Binaural } from './binaural';
import { Equalizer } from './equalizer';
import { GraphicEq } from './graphic-eq';
import { isIos, isSafari } from './platform';
import { disconnect, type AudioStage } from './stage';

export interface CrossfadeOutput {
    gain: GainNode;
    disconnect(): void;
}

type GraphListener = (source: MediaElementAudioSourceNode | null) => void;

const AudioContextClass = (): typeof AudioContext | undefined =>
    window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

const createMonoStage = (ctx: BaseAudioContext): AudioStage => {
    const splitter = ctx.createChannelSplitter(2);
    const left = ctx.createGain();
    const right = ctx.createGain();
    const merger = ctx.createChannelMerger(2);
    left.gain.value = 0.5;
    right.gain.value = 0.5;
    return {
        attach(input) {
            input.connect(splitter);
            splitter.connect(left, 0);
            splitter.connect(right, 1);
            for (const node of [left, right]) {
                node.connect(merger, 0, 0);
                node.connect(merger, 0, 1);
            }
            return merger;
        },
        detach: () => disconnect(splitter, left, right, merger),
    };
};

class AudioGraph {
    readonly equalizer = new Equalizer(() => this.connect());
    readonly graphicEq = new GraphicEq(() => this.connect());
    private ctx: AudioContext | null = null;
    private readonly sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
    private element: HTMLMediaElement | null = null;
    private source: MediaElementAudioSourceNode | null = null;
    private insertNode: AudioNode | null = null;
    private analyser: AnalyserNode | null = null;
    private volumeNode: GainNode | null = null;
    private mono: AudioStage | null = null;
    private binaural: Binaural | null = null;
    private monoEnabled = getSetting(SETTINGS.monoAudio);
    private binauralEnabled = getSetting(SETTINGS.binaural).enabled;
    private volume = 1;
    private readonly listeners = new Set<GraphListener>();

    get context(): AudioContext | null {
        return this.ctx;
    }

    get analyserNode(): AnalyserNode | null {
        return this.analyser;
    }

    get sourceNode(): MediaElementAudioSourceNode | null {
        return this.source;
    }

    get volumeParam(): AudioParam | null {
        return this.volumeNode?.gain ?? null;
    }

    get insert(): AudioNode | null {
        return this.insertNode;
    }

    get binauralStatus() {
        return this.binaural?.status ?? null;
    }

    isReady(): boolean {
        return this.ctx !== null && this.source !== null;
    }

    init(element: HTMLMediaElement): void {
        if (this.ctx) return;
        const Ctor = AudioContextClass();
        if (!Ctor) return;
        let ctx: AudioContext;
        try {
            ctx = new Ctor({ latencyHint: isIos || isSafari ? 'interactive' : 'playback' });
        } catch {
            ctx = new Ctor();
        }
        try {
            ctx.destination.channelCount = Math.min(ctx.destination.maxChannelCount, 8);
            ctx.destination.channelCountMode = 'explicit';
            ctx.destination.channelInterpretation = 'speakers';
        } catch {
            ctx.destination.channelCountMode = 'max';
        }
        this.ctx = ctx;
        this.element = element;
        this.source = this.sourceFor(element);
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 1024;
        this.analyser.smoothingTimeConstant = 0.7;
        this.volumeNode = ctx.createGain();
        this.volumeNode.gain.value = this.volume;
        this.mono = createMonoStage(ctx);
        this.binaural = new Binaural(ctx, getSetting(SETTINGS.binaural));
        subscribeSetting(SETTINGS.monoAudio, (enabled) => {
            this.monoEnabled = enabled;
            this.connect();
        });
        subscribeSetting(SETTINGS.binaural, (config) => {
            const structural = this.binaural?.configure(config) ?? false;
            if (structural || config.enabled !== this.binauralEnabled) {
                this.binauralEnabled = config.enabled;
                this.connect();
            }
        });
        ctx.addEventListener('statechange', () => {
            if (ctx.state === 'running' || ctx.state === 'closed') return;
            setTimeout(() => {
                if (ctx.state !== 'running') ctx.resume().catch(() => undefined);
            }, 100);
        });
        this.connect();
    }

    changeSource(element: HTMLMediaElement): void {
        if (!this.ctx) return this.init(element);
        if (this.element === element) return;
        disconnect(this.source);
        this.element = element;
        this.source = this.sourceFor(element);
        this.connect();
    }

    createCrossfadeOutput(element: HTMLMediaElement): CrossfadeOutput | null {
        if (!this.ctx) return null;
        const ctx = this.ctx;
        const source = this.sourceFor(element);
        const gain = ctx.createGain();
        gain.gain.value = 0;
        source.connect(gain);
        gain.connect(ctx.destination);
        return {
            gain,
            disconnect() {
                try {
                    source.disconnect(gain);
                } catch {
                    gain.disconnect();
                }
                disconnect(gain);
            },
        };
    }

    setInsert(node: AudioNode | null): void {
        if (this.insertNode === node) return;
        const previous = this.insertNode;
        this.insertNode = node;
        this.connect();
        if (previous) disconnect(previous);
    }

    async resume(): Promise<boolean> {
        if (!this.ctx) return false;
        const state: string = this.ctx.state;
        if (state !== 'running' && state !== 'closed') await this.ctx.resume().catch(() => undefined);
        if (this.ctx.state === 'running') this.connect();
        return this.ctx.state === 'running';
    }

    setVolume(value: number): void {
        this.volume = Math.max(0, Math.min(1, value));
        if (this.ctx && this.volumeNode) this.volumeNode.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.01);
    }

    setChannelCount(count: number): void {
        if (this.binaural?.setChannels(count) && this.binauralEnabled) this.connect();
    }

    onGraphChange(listener: GraphListener): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    private sourceFor(element: HTMLMediaElement): MediaElementAudioSourceNode {
        let source = this.sources.get(element);
        if (!source && this.ctx) {
            source = this.ctx.createMediaElementSource(element);
            this.sources.set(element, source);
        }
        if (!source) throw new Error('Audio context is not initialized');
        return source;
    }

    private connect(): void {
        const { ctx, source, analyser, volumeNode } = this;
        if (!ctx || !source || !analyser || !volumeNode) return;
        const stages: AudioStage[] = [this.mono, this.binaural, this.equalizer, this.graphicEq].filter(
            (s): s is AudioStage => s !== null
        );
        const insert = this.insertNode;
        disconnect(source, insert, analyser, volumeNode);
        for (const stage of stages) stage.detach();
        try {
            let last: AudioNode = source;
            if (insert) {
                source.connect(insert);
                last = insert;
            }
            if (this.monoEnabled && this.mono) last = this.mono.attach(last);
            if (this.binauralEnabled && this.binaural) last = this.binaural.attach(last);
            if (this.equalizer.enabled) last = this.equalizer.attach(last);
            if (this.graphicEq.snapshot.enabled) last = this.graphicEq.attach(last);
            last.connect(analyser);
            analyser.connect(volumeNode);
            volumeNode.connect(ctx.destination);
            for (const listener of this.listeners) listener(source);
        } catch {
            source.connect(ctx.destination);
        }
    }
}

export const audioGraph = new AudioGraph();
