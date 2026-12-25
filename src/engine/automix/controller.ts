import { probeStream } from '@/engine/api/probe';
import { activeSource, sourceScopedId } from '@/engine/api/source-choice';
import { audioGraph } from '@/engine/audio/graph';
import { createMediaUrl, isDeviceMediaUrl, releaseMediaUrl } from '@/engine/audio/media-url';
import type { ReplayGainValues } from '@/engine/audio/replay-gain';
import type { PlayerCore, PreparedPlayback } from '@/engine/playback/core';
import { nativeOutput } from '@/engine/playback/native';
import { refreshSession, resolveStream, type StreamInfo } from '@/engine/playback/stream';
import { getSetting, subscribeSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { Track } from '@/engine/types';
import { createAnalysisWorker, loadSegueAssets, segueWorkletUrl, type SegueAssets } from './assets';
import { analysisCache, type CachedAnalysis } from './cache';
import {
    EV_ABORTED,
    EV_ENGAGED,
    EV_ENGAGE_FAILED,
    EV_FORCED_SPLICE,
    EV_HANDOFF_DONE,
    EV_HANDOFF_FAILED,
    EV_HANDOFF_READY,
    EV_HANDOVER_DUE,
    EV_IDLE,
    EV_STARVED,
    GENTLE_STRETCH,
    MAX_DELAY_SECONDS,
    MAX_STRETCH,
    MODE_IDLE,
    PLAN_EVAL,
    STATUS,
    STYLE_LIMITS,
    clockAt,
    decodeBudgetBytes,
    encodePlanOptions,
    expectedCaptureStart,
    fitsDecodeBudget,
    getAutomixSupport,
    gainToDb,
    handoffCorrectionSeconds,
    handoffDelay,
    isAutomixTrack,
    monoRange,
    needWindow,
    referenceSlice,
    splitReplayGain,
    type AutomixSupport,
    type NavigatorInfo,
    type Reference,
} from './core';
import { SegueWasm, type PlanSummary } from './wasm';

const TICK_MS = 250;
const PREPARE_REMAINING = 180;
const PREPARE_MIN_REMAINING = 26;
const PREPARE_MIN_ELAPSED = 6;
const MIN_DURATION = 45;
const PLAN_EARLIEST_LEAD = 20;
const ENGAGE_LEAD = 8;
const ENGAGE_DEADLINE = 0.5;
const ENGAGE_CAPTURE = 1;
const ENGAGE_RADIUS = 0.35;
const MAX_ENGAGE_TRIES = 5;
const HANDOFF_CAPTURE = 0.5;
const HANDOFF_RADIUS = 0.15;
const HANDOVER_LEAD = 0.12;
const MAX_HANDOFF_TRIES = 6;
const MIN_CORRELATION = 0.9;
const MAX_BIAS_SECONDS = 0.3;
const ANALYSIS_CHUNK_SECONDS = 8;
const UPLOAD_CHUNK_SECONDS = 0.5;
const WORKER_IDLE_MS = 20_000;
const CALL_TIMEOUT_MS = 8000;
const NODE_BOOT_MS = 6000;
const MAX_NODE_FAILURES = 3;
const MIN_BLOB_BYTES = 16_384;

export type AutomixState =
    'idle' | 'preparing' | 'armed' | 'engaging' | 'active' | 'handover' | 'handoff' | 'tail' | 'fallback';

const HOLDING = new Set<AutomixState>(['armed', 'engaging', 'active', 'handover', 'handoff']);
const ENGAGED = new Set<AutomixState>(['engaging', 'active', 'handover', 'handoff']);
const STALE_CHECKED = new Set<AutomixState>(['preparing', 'armed', 'engaging', 'active']);

const analysisId = (track: Track): string => sourceScopedId(track.id, activeSource(track.id));

class Cancelled extends Error {
    constructor() {
        super('automix job cancelled');
        this.name = 'Cancelled';
    }
}

class PermanentFailure extends Error {}

interface Job {
    id: number;
    a: Track;
    b: Track;
    ea: HTMLAudioElement;
    eb: HTMLAudioElement;
    pairKey: string;
    cancelled: boolean;
    fetches: AbortController;
    aRg: ReplayGainValues | null;
    bRg: ReplayGainValues | null;
    sr: number;
    bStream: StreamInfo | null;
    plan: PlanSummary | null;
    planBytes: Uint8Array<ArrayBuffer> | null;
    aRef: Reference | null;
    bRef: Reference | null;
    loaded: boolean;
    engaging: boolean;
    engageTries: number;
    nextEngageAt: number;
    bias: number;
    handoffReady: boolean;
    handoffBusy: boolean;
    handoffTries: number;
    handoffTimer: ReturnType<typeof setTimeout> | undefined;
    lastDelay: number | null;
}

interface BlobEntry {
    blob: Blob;
    url: string | null;
    owned: boolean;
    stream: StreamInfo | null;
    transient: boolean;
}

interface NodeReply {
    type: string;
    id?: number;
    status?: number[];
    frame?: number;
    ok?: boolean;
    ready?: boolean;
    events?: number;
    message?: string;
    data?: Float32Array;
    from?: number;
    captureEnd?: number;
    clock?: number;
    bOffset?: number;
}

interface WorkerReply {
    type: string;
    id: number;
    message?: string;
    bytes?: Uint8Array<ArrayBuffer>;
    summary?: CachedAnalysis['summary'];
}

interface Pending<T> {
    resolve(value: T): void;
    reject(error: unknown): void;
    timer?: ReturnType<typeof setTimeout>;
}

export interface AutomixGraph {
    isReady(): boolean;
    readonly context: AudioContext | null;
    readonly insert: AudioNode | null;
    setInsert(node: AudioNode | null): void;
}

export interface AutomixDeps {
    graph?: AutomixGraph;
    support?: () => AutomixSupport;
    loadAssets?: () => Promise<SegueAssets>;
    workletUrl?: () => string;
    createWorker?: () => Worker;
    createNode?: (ctx: AudioContext, options: AudioWorkletNodeOptions) => AudioWorkletNode;
}

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

const isRealtimeRate = (element: HTMLMediaElement) => Math.abs((element.playbackRate || 1) - 1) < 1e-3;

const fetchBlob = async (url: string, signal: AbortSignal): Promise<Blob> => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`audio fetch failed (${response.status})`);
    const blob = await response.blob();
    if (blob.size < MIN_BLOB_BYTES || blob.type.startsWith('text/')) throw new Error('audio fetch returned no audio');
    return blob;
};

const channelData = (buffer: AudioBuffer): Float32Array[] => {
    const out: Float32Array[] = [];
    for (let c = 0; c < Math.min(2, buffer.numberOfChannels); c++) out.push(buffer.getChannelData(c));
    return out;
};

const makeReference = (buffer: AudioBuffer, from: number, to: number): Reference => {
    const sr = buffer.sampleRate;
    const start = Math.max(0, Math.floor(from * sr));
    const end = Math.min(buffer.length, Math.ceil(to * sr));
    return { base: start, data: monoRange(channelData(buffer), start, Math.max(0, end - start)) };
};

export class AutomixController {
    state: AutomixState = 'idle';
    private core: PlayerCore | null = null;
    private readonly graph: AutomixGraph;
    private readonly deps: Required<Omit<AutomixDeps, 'graph'>>;
    private supportCache: AutomixSupport | null = null;
    private job: Job | null = null;
    private jobSeq = 0;
    private helper: SegueWasm | null = null;
    private helperPromise: Promise<SegueWasm> | null = null;
    private worker: Worker | null = null;
    private workerPromise: Promise<Worker> | null = null;
    private workerIdleTimer: ReturnType<typeof setTimeout> | undefined;
    private readonly workerCalls = new Map<number, Pending<WorkerReply>>();
    private node: AudioWorkletNode | null = null;
    private nodePromise: Promise<AudioWorkletNode | null> | null = null;
    private nodeFailures = 0;
    private workletContext: BaseAudioContext | null = null;
    private readonly calls = new Map<number, Pending<NodeReply>>();
    private callSeq = 0;
    private status: number[] | null = null;
    private latencyBias = 0;
    private readonly failedPairs = new Set<string>();
    private readonly blobs = new Map<string, BlobEntry>();
    private readonly selfSeeks = new Map<HTMLMediaElement, number>();
    private readonly selfPauses = new Set<HTMLMediaElement>();
    private flushTimer: ReturnType<typeof setTimeout> | undefined;
    private flushOnIdle = false;
    private timer: ReturnType<typeof setInterval> | null = null;
    private readonly listeners = new Set<(state: AutomixState) => void>();

    constructor(deps: AutomixDeps = {}) {
        this.graph = deps.graph ?? audioGraph;
        this.deps = {
            support: deps.support ?? getAutomixSupport,
            loadAssets: deps.loadAssets ?? loadSegueAssets,
            workletUrl: deps.workletUrl ?? segueWorkletUrl,
            createWorker: deps.createWorker ?? createAnalysisWorker,
            createNode: deps.createNode ?? ((ctx, options) => new AudioWorkletNode(ctx, 'monochrome-segue', options)),
        };
    }

    get support(): AutomixSupport {
        this.supportCache ??= this.deps.support();
        return this.supportCache;
    }

    isEnabled(): boolean {
        return this.support.supported && getSetting(SETTINGS.automix) && !this.core?.native;
    }

    holding(): boolean {
        return !!this.job && HOLDING.has(this.state) && this.isEnabled();
    }

    suppressesEnded(element: HTMLMediaElement): boolean {
        const job = this.job;
        if (!job || !this.isEnabled()) return false;
        if (ENGAGED.has(this.state)) return true;
        if ((this.state === 'armed' || this.state === 'preparing') && element === job.ea) {
            this.cancelJob('ended', true);
        }
        return false;
    }

    onChange(listener: (state: AutomixState) => void): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    private setState(state: AutomixState) {
        if (this.state === state) return;
        this.state = state;
        for (const listener of this.listeners) listener(state);
    }

    attach(core: PlayerCore): void {
        if (this.core) return;
        this.core = core;
        core.eachElement((element) => {
            element.addEventListener('seeking', () => this.onSeeking(element));
            element.addEventListener('pause', () => this.onPause(element));
            element.addEventListener('play', () => this.onPlay(element));
            element.addEventListener('ratechange', () => this.onRateChange(element));
        });
        if (!this.support.supported) return;
        nativeOutput.subscribe(() => this.refresh());
        subscribeSetting(SETTINGS.automix, () => this.refresh());
        subscribeSetting(SETTINGS.automixStyle, () => this.invalidatePlan());
        subscribeSetting(SETTINGS.automixTempoMatch, () => this.invalidatePlan());
        subscribeSetting(SETTINGS.crossfadeDuration, () => this.invalidatePlan());
        subscribeSetting(SETTINGS.replayGainMode, () => this.invalidatePlan());
        this.refresh();
    }

    private refresh() {
        if (this.isEnabled()) {
            this.timer ??= setInterval(() => this.tick(), TICK_MS);
            this.tick();
            return;
        }
        this.cancelJob('disabled');
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
        this.releaseNode();
        this.terminateWorker();
        this.revokeBlobs(new Set());
        this.setState('idle');
        this.core?.applyVolume();
    }

    outputReplaced(): void {
        this.cancelJob('graph');
        this.releaseNode();
        this.workletContext = null;
    }

    private invalidatePlan() {
        if (this.state === 'preparing' || this.state === 'armed') this.cancelJob('settings');
    }

    ownsGraph(): boolean {
        return !!this.node && this.graph.insert === this.node;
    }

    splitVolume(curved: number, scale: number, sleep: number): number | null {
        if (!this.ownsGraph()) return null;
        const split = splitReplayGain(curved, scale, sleep);
        this.post({ type: 'gain', value: split.gain });
        const job = this.job;
        if (job?.loaded) {
            this.post({ type: 'deck-gain', deck: 0, value: this.gainFor(job.aRg).gain });
            this.post({ type: 'deck-gain', deck: 1, value: this.gainFor(job.bRg).gain });
        }
        return split.volume;
    }

    private gainFor(values: ReplayGainValues | null) {
        const parts = this.core?.volumeParts(values) ?? { curved: 1, scale: 1, sleep: 1 };
        return splitReplayGain(parts.curved, parts.scale, parts.sleep);
    }

    private wantsGraph(): boolean {
        if (!this.isEnabled() || !this.node) return false;
        const channels = this.core?.stream?.probe?.channels ?? 2;
        return channels <= 2 || ENGAGED.has(this.state);
    }

    private syncGraph(): boolean {
        if (!this.graph.isReady()) return false;
        const want = this.wantsGraph();
        if (want === this.ownsGraph()) return false;
        this.graph.setInsert(want ? this.node : null);
        return true;
    }

    private ensureNode(): Promise<AudioWorkletNode | null> | null {
        if (this.node || this.nodePromise || this.nodeFailures >= MAX_NODE_FAILURES) return this.nodePromise;
        const ctx = this.graph.context;
        if (!this.graph.isReady() || !ctx?.audioWorklet) return null;
        this.nodePromise = (async () => {
            const assets = await this.deps.loadAssets();
            if (this.workletContext !== ctx) {
                await ctx.audioWorklet.addModule(this.deps.workletUrl());
                this.workletContext = ctx;
            }
            if (!this.isEnabled()) return null;
            const create = (processorOptions: object) =>
                this.deps.createNode(ctx, {
                    numberOfInputs: 1,
                    numberOfOutputs: 1,
                    outputChannelCount: [2],
                    channelCount: 2,
                    channelCountMode: 'explicit',
                    channelInterpretation: 'speakers',
                    processorOptions,
                });
            let node: AudioWorkletNode;
            let sentModule = true;
            try {
                node = create({ module: assets.module });
            } catch {
                sentModule = false;
                node = create({ bytes: assets.bytes.slice(0) });
            }
            let ready = await this.waitForNode(node);
            if (!ready && sentModule) {
                node.port.onmessage = null;
                node = create({ bytes: assets.bytes.slice(0) });
                ready = await this.waitForNode(node);
            }
            if (!ready) throw new Error('engine failed to start');
            if (!this.isEnabled() || this.graph.context !== ctx) {
                node.port.postMessage({ type: 'dispose' });
                return null;
            }
            node.port.onmessage = (event: MessageEvent<NodeReply>) => this.onNodeMessage(event.data);
            this.node = node;
            this.core?.applyVolume();
            if (this.syncGraph()) this.core?.applyVolume();
            return node;
        })()
            .catch((error: unknown) => {
                this.nodeFailures++;
                console.warn('[automix] engine unavailable', error);
                return null;
            })
            .finally(() => {
                this.nodePromise = null;
            });
        return this.nodePromise;
    }

    private waitForNode(node: AudioWorkletNode): Promise<boolean> {
        return new Promise((resolve) => {
            const timer = setTimeout(() => resolve(false), NODE_BOOT_MS);
            node.port.onmessage = (event: MessageEvent<NodeReply>) => {
                const type = event.data?.type;
                if (type !== 'ready' && type !== 'error') return;
                clearTimeout(timer);
                resolve(type === 'ready');
            };
        });
    }

    private releaseNode() {
        const node = this.node;
        if (!node) return;
        if (this.graph.insert === node) this.graph.setInsert(null);
        this.node = null;
        this.status = null;
        try {
            node.port.postMessage({ type: 'dispose' });
            node.port.onmessage = null;
        } catch {
            return;
        } finally {
            for (const pending of this.calls.values()) {
                clearTimeout(pending.timer);
                pending.reject(new Cancelled());
            }
            this.calls.clear();
        }
    }

    private post(message: object, transfer: Transferable[] = []) {
        if (!this.node) return;
        try {
            this.node.port.postMessage(message, transfer);
        } catch (error) {
            console.warn('[automix] engine message failed', error);
        }
    }

    private call(message: { type: string } & Record<string, unknown>, transfer?: Transferable[]): Promise<NodeReply> {
        if (!this.node) return Promise.reject(new Cancelled());
        const id = ++this.callSeq;
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                this.calls.delete(id);
                reject(new Error(`engine timeout (${message.type})`));
            }, CALL_TIMEOUT_MS);
            this.calls.set(id, { resolve, reject, timer });
            this.post({ ...message, id }, transfer);
        });
    }

    private onNodeMessage(data: NodeReply | undefined) {
        if (!data) return;
        if (data.status) this.status = data.status;
        const pending = data.id ? this.calls.get(data.id) : undefined;
        if (data.id && pending) {
            this.calls.delete(data.id);
            clearTimeout(pending.timer);
            pending.resolve(data);
            return;
        }
        if (data.type === 'status' && data.events) this.handleEvents(data.events, data.status ?? []);
        if (data.type === 'error') console.warn('[automix] engine error', data.message);
    }

    private getHelper(): Promise<SegueWasm> {
        if (this.helper) return Promise.resolve(this.helper);
        this.helperPromise ??= this.deps
            .loadAssets()
            .then(({ module }) => SegueWasm.create(module))
            .then((helper) => {
                this.helper = helper;
                return helper;
            })
            .finally(() => {
                this.helperPromise = null;
            });
        return this.helperPromise;
    }

    private getWorker(): Promise<Worker> {
        clearTimeout(this.workerIdleTimer);
        if (this.worker) return Promise.resolve(this.worker);
        this.workerPromise ??= (async () => {
            const assets = await this.deps.loadAssets();
            const worker = this.deps.createWorker();
            worker.onmessage = (event: MessageEvent<WorkerReply>) => this.onWorkerMessage(event.data);
            worker.onerror = (event) => {
                console.warn('[automix] analysis worker error', event.message);
                this.terminateWorker();
            };
            this.worker = worker;
            try {
                await this.workerCall({ type: 'init', module: assets.module });
            } catch {
                await this.workerCall({ type: 'init', bytes: assets.bytes.slice(0) });
            }
            return worker;
        })()
            .catch((error: unknown) => {
                this.terminateWorker();
                throw error;
            })
            .finally(() => {
                this.workerPromise = null;
            });
        return this.workerPromise;
    }

    private workerCall(
        message: { type: string; id?: number } & Record<string, unknown>,
        transfer: Transferable[] = []
    ): Promise<WorkerReply> {
        const worker = this.worker;
        if (!worker) return Promise.reject(new Cancelled());
        const id = message.id ?? ++this.callSeq;
        return new Promise((resolve, reject) => {
            this.workerCalls.set(id, { resolve, reject });
            try {
                worker.postMessage({ ...message, id }, transfer);
            } catch (error) {
                this.workerCalls.delete(id);
                reject(error);
            }
        });
    }

    private onWorkerMessage(data: WorkerReply | undefined) {
        if (!data) return;
        const pending = this.workerCalls.get(data.id);
        if (!pending) return;
        this.workerCalls.delete(data.id);
        if (data.type === 'error') pending.reject(new Error(data.message));
        else pending.resolve(data);
    }

    private scheduleWorkerIdle() {
        clearTimeout(this.workerIdleTimer);
        this.workerIdleTimer = setTimeout(() => {
            if (this.workerCalls.size === 0) this.terminateWorker();
        }, WORKER_IDLE_MS);
    }

    private terminateWorker() {
        clearTimeout(this.workerIdleTimer);
        this.worker?.terminate();
        this.worker = null;
        for (const pending of this.workerCalls.values()) pending.reject(new Cancelled());
        this.workerCalls.clear();
    }

    private candidate() {
        const core = this.core;
        return core ? core.queue.findPlayable((track) => core.isPlayable(track)) : null;
    }

    private sleepsAtTrackEnd(): boolean {
        return this.core?.sleep.state.mode === 'track';
    }

    tick(): void {
        const core = this.core;
        if (!core || !this.isEnabled()) return;
        if (this.graph.isReady() && !this.node) void this.ensureNode();
        if (this.syncGraph()) core.applyVolume();
        if (!this.ownsGraph()) {
            if (this.job) this.cancelJob('graph');
            return;
        }
        const job = this.job;
        if (job && STALE_CHECKED.has(this.state)) {
            const candidate = this.candidate();
            const stale =
                core.track?.id !== job.a.id ||
                core.active !== job.ea ||
                candidate?.entry.track.id !== job.b.id ||
                this.sleepsAtTrackEnd() ||
                !core.playGate();
            if (stale || (core.crossfading && (this.state === 'preparing' || this.state === 'armed'))) {
                this.cancelJob('stale');
                return;
            }
        }
        if (this.state === 'idle') this.maybePrepare();
        else if (this.state === 'armed') this.armedTick();
    }

    private maybePrepare() {
        const core = this.core;
        if (!core) return;
        const el = core.active;
        const track = core.track;
        if (el.paused || !track || core.loading || core.crossfading || this.sleepsAtTrackEnd()) return;
        if (!isRealtimeRate(el) || !isAutomixTrack(track) || !core.stream?.url) return;
        const duration = el.duration;
        if (!Number.isFinite(duration) || duration < MIN_DURATION) return;
        const remaining = duration - el.currentTime;
        if (el.currentTime < PREPARE_MIN_ELAPSED && duration > PREPARE_REMAINING + PREPARE_MIN_ELAPSED) return;
        if (remaining > PREPARE_REMAINING || remaining < PREPARE_MIN_REMAINING) return;
        const candidate = this.candidate();
        const next = candidate?.entry.track;
        if (!next || !isAutomixTrack(next) || next.id === track.id) return;
        const pairKey = `${track.id}>${next.id}`;
        if (this.failedPairs.has(pairKey)) return;
        const job: Job = {
            id: ++this.jobSeq,
            a: track,
            b: next,
            ea: el,
            eb: core.inactive,
            pairKey,
            cancelled: false,
            fetches: new AbortController(),
            aRg: core.rgValues,
            bRg: null,
            sr: this.graph.context?.sampleRate ?? 48_000,
            bStream: null,
            plan: null,
            planBytes: null,
            aRef: null,
            bRef: null,
            loaded: false,
            engaging: false,
            engageTries: 0,
            nextEngageAt: 0,
            bias: 0,
            handoffReady: false,
            handoffBusy: false,
            handoffTries: 0,
            handoffTimer: undefined,
            lastDelay: null,
        };
        this.job = job;
        this.setState('preparing');
        this.prepare(job).catch((error: unknown) => {
            if (error instanceof Cancelled || job.cancelled) return;
            console.warn('[automix] transition unavailable', describe(error));
            this.failJob(job, error instanceof PermanentFailure);
        });
    }

    private check(job: Job) {
        if (job.cancelled || job !== this.job) throw new Cancelled();
    }

    private async prepare(job: Job) {
        const core = this.core;
        const ctx = this.graph.context;
        if (!core || !ctx) throw new Cancelled();
        const helper = await this.getHelper();
        this.check(job);
        const version = helper.analysisVersion;

        const next = await this.resolveNext(job);
        this.check(job);
        job.bStream = next.stream;
        this.primeNext(job, next);

        let aAnalysis = await analysisCache.get(analysisId(job.a), version);
        this.check(job);
        if (!aAnalysis) {
            const aBuffer = await this.decode(await this.currentBlob(job), job, job.ea.duration);
            this.check(job);
            aAnalysis = await this.analyze(job, job.a, aBuffer, version);
            this.check(job);
        }

        const held: { buffer: AudioBuffer | null } = { buffer: await this.decode(next.blob, job, job.b.duration || 0) };
        this.check(job);
        const bAnalysis =
            (await analysisCache.get(analysisId(job.b), version)) ??
            (await this.analyze(job, job.b, held.buffer!, version));
        this.check(job);

        const style = STYLE_LIMITS[getSetting(SETTINGS.automixStyle)];
        const options = encodePlanOptions({
            aEarliest: job.ea.currentTime + PLAN_EARLIEST_LEAD,
            maxStretch: getSetting(SETTINGS.automixTempoMatch) ? MAX_STRETCH : GENTLE_STRETCH,
            crossfadeSeconds: getSetting(SETTINGS.crossfadeDuration),
            aGainDb: gainToDb(core.volumeParts(job.aRg).scale),
            bGainDb: gainToDb(core.volumeParts(job.bRg).scale),
            maxBSkip: style.maxBSkip,
            maxBlendSeconds: style.maxBlendSeconds,
            allow: style.allow,
        });
        const planBytes = helper.plan(aAnalysis.bytes, bAnalysis.bytes, options);
        if (!planBytes) throw new PermanentFailure('no viable transition');
        const plan = helper.planJson(planBytes);
        if (!plan) throw new PermanentFailure('plan unreadable');
        job.plan = plan;
        job.planBytes = planBytes;
        if (plan.aStart - job.ea.currentTime < ENGAGE_LEAD + 1) throw new Error('plan too close');

        if (this.status && this.status[STATUS.mode] !== MODE_IDLE) throw new Error('engine busy');
        await this.call({ type: 'clear' });
        this.check(job);
        const loaded = await this.call({ type: 'load', plan: planBytes.slice() });
        this.check(job);
        if (!loaded.ok) throw new Error('engine rejected plan');
        job.loaded = true;

        job.bRef = (await this.loadDeck(job, 1, held, plan.bNeed, plan.handoverB - 3, plan.bNeed[1])).ref;
        this.check(job);

        held.buffer = await this.decode(await this.currentBlob(job), job, job.ea.duration);
        this.check(job);
        const deckA = await this.loadDeck(job, 0, held, plan.aNeed, plan.aNeed[0], plan.aStart + 2);
        job.aRef = deckA.ref;
        this.check(job);
        if (!deckA.ready) throw new Error('engine decks incomplete');
        this.dropTransient(job.a.id);

        this.post({ type: 'deck-gain', deck: 0, value: this.gainFor(job.aRg).gain });
        this.post({ type: 'deck-gain', deck: 1, value: this.gainFor(job.bRg).gain });
        if (job.ea.currentTime > plan.aStart - ENGAGE_DEADLINE - 0.5) throw new Error('plan expired');
        this.setState('armed');
        console.info(
            `[automix] ${plan.technique} at ${plan.aStart.toFixed(1)}s -> ${plan.bStart.toFixed(1)}s ` +
                `(${plan.duration.toFixed(1)}s${plan.beatmatched ? `, ${plan.bars} bars beatmatched` : ''})`
        );
    }

    private async resolveNext(job: Job): Promise<BlobEntry & { stream: StreamInfo; url: string }> {
        const core = this.core;
        if (!core) throw new Cancelled();
        const known = this.blobs.get(job.b.id);
        if (known?.url && known.stream) return { ...known, url: known.url, stream: known.stream };
        const cached = core.preloader.get(job.b.id);
        const info = cached ?? (await resolveStream(job.b, core.quality, { signal: job.fetches.signal }));
        this.check(job);
        const source = refreshSession(info).url;
        const blob = await fetchBlob(source, job.fetches.signal);
        this.check(job);
        const owned = !!info.listenId || (/^https?:/.test(source) && !isDeviceMediaUrl(source));
        const url = owned ? await createMediaUrl(blob) : source;
        const probe = info.probe ?? (info.listenId ? await probeStream(source, info.sourceUrl) : null);
        const stream: StreamInfo = { ...info, url, listenId: null, attempt: 0, probe, preloader: null };
        const entry = { blob, url, owned, stream, transient: false };
        this.blobs.set(job.b.id, entry);
        return entry;
    }

    private primeNext(job: Job, next: { url: string; stream: StreamInfo }) {
        const core = this.core;
        if (!core) return;
        const eb = job.eb;
        if (eb.src !== next.url) {
            eb.pause();
            eb.removeAttribute('src');
            eb.load();
            eb.preload = 'auto';
            eb.src = next.url;
            eb.load();
        }
        const stream = { ...next.stream, preloader: eb };
        job.bStream = stream;
        if (job.b.source.type === 'catalog') core.preloader.store(job.b.id, stream);
    }

    private async currentBlob(job: Job): Promise<Blob> {
        const core = this.core;
        if (!core) throw new Cancelled();
        const known = this.blobs.get(job.a.id);
        if (known) return known.blob;
        const stream = core.track?.id === job.a.id ? core.stream : null;
        const src = stream ? refreshSession(stream).url : job.ea.currentSrc || job.ea.src;
        let blob: Blob | null = null;
        if (src) {
            try {
                blob = await fetchBlob(src, job.fetches.signal);
            } catch (error) {
                if (job.cancelled) throw error;
            }
        }
        this.check(job);
        if (!blob) {
            const info = await resolveStream(job.a, core.quality, { signal: job.fetches.signal });
            this.check(job);
            blob = await fetchBlob(refreshSession(info).url, job.fetches.signal);
        }
        this.check(job);
        this.blobs.set(job.a.id, { blob, url: null, owned: false, stream: null, transient: true });
        return blob;
    }

    private dropTransient(trackId: string) {
        if (this.blobs.get(trackId)?.transient) this.blobs.delete(trackId);
    }

    private async decode(blob: Blob, job: Job, expectedDuration: number): Promise<AudioBuffer> {
        const ctx = this.graph.context;
        if (!ctx) throw new Cancelled();
        const budget = decodeBudgetBytes(navigator as NavigatorInfo);
        const expected = Number(expectedDuration) || 0;
        if (expected > 0 && !fitsDecodeBudget(expected, ctx.sampleRate, 2, budget)) {
            throw new PermanentFailure('track too long to analyse');
        }
        const data = await blob.arrayBuffer();
        this.check(job);
        let buffer: AudioBuffer;
        try {
            buffer = await ctx.decodeAudioData(data);
        } catch {
            throw new PermanentFailure('track could not be decoded');
        }
        this.check(job);
        if (buffer.numberOfChannels > 2) throw new PermanentFailure('multichannel audio');
        if (!fitsDecodeBudget(buffer.duration, buffer.sampleRate, buffer.numberOfChannels, budget)) {
            throw new PermanentFailure('track too long to analyse');
        }
        if (expected > 0 && Math.abs(buffer.duration - expected) > Math.max(2, expected * 0.02)) {
            throw new PermanentFailure('decoded audio does not match the playing stream');
        }
        return buffer;
    }

    private async analyze(job: Job, track: Track, buffer: AudioBuffer, version: number): Promise<CachedAnalysis> {
        await this.getWorker();
        this.check(job);
        const id = ++this.callSeq;
        const data = channelData(buffer);
        try {
            await this.workerCall({
                type: 'analyze-begin',
                id,
                sampleRate: buffer.sampleRate,
                channels: data.length,
                seconds: buffer.duration,
            });
            const step = Math.round(ANALYSIS_CHUNK_SECONDS * buffer.sampleRate);
            for (let offset = 0; offset < buffer.length; offset += step) {
                this.check(job);
                const end = Math.min(buffer.length, offset + step);
                const parts = data.map((channel) => channel.slice(offset, end));
                await this.workerCall(
                    { type: 'analyze-chunk', id, channels: parts },
                    parts.map((part) => part.buffer)
                );
            }
            this.check(job);
            const result = await this.workerCall({ type: 'analyze-end', id });
            if (!result.bytes) throw new Error('analysis failed');
            const summary = result.summary ?? null;
            await analysisCache.put(analysisId(track), version, result.bytes, summary);
            return { bytes: result.bytes, summary };
        } catch (error) {
            if (error instanceof Cancelled) this.worker?.postMessage({ type: 'analyze-cancel', id });
            throw error;
        } finally {
            this.scheduleWorkerIdle();
        }
    }

    private async loadDeck(
        job: Job,
        deck: number,
        held: { buffer: AudioBuffer | null },
        need: [number, number],
        from: number,
        to: number
    ): Promise<{ ready: boolean; ref: Reference }> {
        const buffer = held.buffer;
        held.buffer = null;
        if (!buffer) throw new Cancelled();
        const reply = await this.uploadDeck(job, deck, buffer, need);
        return { ready: !!reply?.ready, ref: makeReference(buffer, from, to) };
    }

    private async uploadDeck(
        job: Job,
        deck: number,
        buffer: AudioBuffer,
        need: [number, number]
    ): Promise<NodeReply | null> {
        const { start, frames } = needWindow(need, buffer.sampleRate, buffer.length);
        if (frames <= 0) throw new Error('empty deck window');
        const data = channelData(buffer);
        const reserved = await this.call({ type: 'reserve', deck, start, frames, channels: data.length });
        this.check(job);
        if (!reserved.ok) throw new Error('engine rejected deck');
        const step = Math.round(UPLOAD_CHUNK_SECONDS * buffer.sampleRate);
        let reply: NodeReply | null = null;
        for (let offset = 0; offset < frames; offset += step) {
            this.check(job);
            const n = Math.min(step, frames - offset);
            const parts = data.map((channel) => channel.slice(start + offset, start + offset + n));
            reply = await this.call(
                { type: 'pcm', deck, offset, channels: parts },
                parts.map((part) => part.buffer)
            );
        }
        return reply;
    }

    private armedTick() {
        const job = this.job;
        const plan = job?.plan;
        if (!job || !plan) return;
        const el = job.ea;
        if (!isRealtimeRate(el)) return this.failJob(job, false);
        if (el.paused) return;
        const t = el.currentTime;
        if (t >= plan.aStart - ENGAGE_DEADLINE) {
            console.warn('[automix] missed the mix-in point');
            return this.failJob(job, false);
        }
        if (t >= plan.aStart - ENGAGE_LEAD && !job.engaging && performance.now() >= job.nextEngageAt) {
            this.tryEngage(job).catch((error: unknown) => {
                if (error instanceof Cancelled || job.cancelled) return;
                console.warn('[automix] engage failed', describe(error));
                this.failJob(job, false);
            });
        }
    }

    private async tryEngage(job: Job) {
        job.engaging = true;
        try {
            const ctx = this.graph.context;
            if (!ctx || !job.aRef) throw new Cancelled();
            const sr = job.sr;
            const helper = await this.getHelper();
            const len = Math.round(ENGAGE_CAPTURE * sr);
            const requestFrame = ctx.currentTime * sr;
            const elementTime = job.ea.currentTime;
            const cap = await this.call({ type: 'capture', len });
            this.check(job);
            if (this.state !== 'armed') return;
            job.engageTries++;
            const retry = () => {
                job.nextEngageAt = performance.now() + 350;
                if (job.engageTries >= MAX_ENGAGE_TRIES) this.failJob(job, false);
            };
            if (!cap.data || cap.data.length < len || job.ea.paused) return retry();
            const radius = Math.round(ENGAGE_RADIUS * sr);
            const raw = expectedCaptureStart({
                elementTime,
                requestFrame,
                captureEnd: cap.captureEnd ?? 0,
                from: cap.from ?? 0,
                sampleRate: sr,
            });
            const slice = referenceSlice(job.aRef, raw - this.latencyBias, len, radius);
            const found = slice ? helper.align(cap.data, slice.data, slice.expected, radius) : null;
            if (!slice || !found || found.correlation < MIN_CORRELATION) return retry();
            const aSample = slice.start + found.offset;
            const res = await this.call({ type: 'engage', from: cap.from ?? 0, aSample });
            this.check(job);
            if (!res.ok) return retry();
            const limit = MAX_BIAS_SECONDS * sr;
            job.bias = Math.max(-limit, Math.min(limit, raw - aSample));
            this.latencyBias = job.bias;
            this.setState('engaging');
        } finally {
            job.engaging = false;
        }
    }

    private handleEvents(events: number, status: number[]) {
        const job = this.job;
        if (events & EV_ENGAGED && job && this.state === 'engaging') this.setState('active');
        if (events & EV_ENGAGE_FAILED && job && this.state === 'engaging') {
            this.setState('armed');
            job.nextEngageAt = performance.now() + 300;
            if (job.engageTries >= MAX_ENGAGE_TRIES) this.failJob(job, false);
        }
        if (events & EV_HANDOVER_DUE && job && this.state === 'active') {
            this.handover(job, status).catch((error: unknown) => {
                if (error instanceof Cancelled) return;
                console.warn('[automix] handover failed', describe(error));
                this.post({ type: 'abort' });
            });
        }
        if (events & EV_HANDOFF_READY && job) {
            job.handoffReady = true;
            if (this.state === 'handoff') this.scheduleHandoff(job, 0);
        }
        if (events & EV_HANDOFF_FAILED && job && this.state === 'handoff') this.scheduleHandoff(job, 300);
        if (events & (EV_HANDOFF_DONE | EV_FORCED_SPLICE) && job) {
            this.setState('tail');
            if (this.core) this.core.silence.skipped = true;
        }
        if (events & (EV_ABORTED | EV_STARVED) && job && this.state !== 'tail') {
            if (events & EV_STARVED) console.warn('[automix] deck ran dry, released to live playback');
            if (this.state === 'handover' || this.state === 'handoff') this.setState('tail');
            else this.failJob(job, false, true);
        }
        if (events & EV_IDLE) this.onEngineIdle(status);
    }

    private onEngineIdle(status: number[]) {
        const job = this.job;
        if (job && (this.state === 'tail' || this.state === 'handover' || this.state === 'handoff')) {
            this.finishJob(job);
        }
        if (this.flushOnIdle) {
            this.flushOnIdle = false;
            this.post({ type: 'flush' });
        }
        if (!this.job) this.post({ type: 'clear' });
        const delay = status[STATUS.delay] ?? 0;
        if (delay > 0 && this.core?.active.paused) this.scheduleFlush(delay);
    }

    private finishJob(job: Job) {
        if (this.job !== job) return;
        job.cancelled = true;
        job.aRef = null;
        job.bRef = null;
        clearTimeout(job.handoffTimer);
        this.job = null;
        this.setState('idle');
        this.post({ type: 'clear' });
        this.revokeBlobs(this.keepIds());
    }

    private async handover(job: Job, status: number[]) {
        const core = this.core;
        const ctx = this.graph.context;
        const stream = job.bStream;
        const candidate = this.candidate();
        if (!core || !ctx || !stream || !job.planBytes || candidate?.entry.track.id !== job.b.id) {
            this.cancelJob('queue changed');
            return;
        }
        this.setState('handover');
        const helper = await this.getHelper();
        this.check(job);
        const sr = job.sr;
        const now = clockAt(status, ctx.currentTime * sr) / sr;
        const position = helper.planEval(job.planBytes, PLAN_EVAL.liveBPosition, now);
        if (!Number.isFinite(position)) throw new Error('plan evaluation failed');
        const { ea, eb } = job;
        eb.volume = 1;
        eb.muted = ea.muted;
        eb.playbackRate = 1;
        eb.preservesPitch = ea.preservesPitch;
        this.markSelfSeek(eb);
        eb.currentTime = Math.max(0, position + HANDOVER_LEAD + job.bias / sr);
        core.queue.index = candidate.index;
        const prepared: PreparedPlayback = { element: eb, stream, automix: true };
        const started = core.playFromQueue(0, { gesture: true, prepared });
        core.silence.skipped = true;
        if (!ea.paused) {
            this.selfPauses.add(ea);
            ea.pause();
        }
        await started;
        core.preloader.discard(job.b.id);
        if (this.job !== job) return;
        if (eb.paused || core.active !== eb) {
            this.post({ type: 'abort' });
            throw new Cancelled();
        }
        if (this.state !== 'handover') return;
        this.setState('handoff');
        job.handoffTries = 0;
        if (job.handoffReady) this.scheduleHandoff(job, 250);
    }

    private scheduleHandoff(job: Job, ms: number) {
        clearTimeout(job.handoffTimer);
        job.handoffTimer = setTimeout(() => {
            this.tryHandoff(job).catch((error: unknown) => {
                if (error instanceof Cancelled) return;
                console.warn('[automix] handoff attempt failed', describe(error));
                this.scheduleHandoff(job, 400);
            });
        }, ms);
    }

    private async tryHandoff(job: Job) {
        if (this.job !== job || this.state !== 'handoff' || job.handoffBusy || !job.bRef) return;
        job.handoffBusy = true;
        try {
            const sr = job.sr;
            const max = Math.floor(MAX_DELAY_SECONDS * sr);
            const target = Math.round(HANDOVER_LEAD * sr);
            job.handoffTries++;
            if (job.handoffTries > MAX_HANDOFF_TRIES) {
                const fallback = job.lastDelay ?? target;
                this.post({ type: 'force-splice', delay: Math.max(0, Math.min(max, fallback)) });
                return;
            }
            const eb = job.eb;
            if (eb.paused || eb.seeking || eb.readyState < 3) {
                job.handoffTries--;
                this.scheduleHandoff(job, 300);
                return;
            }
            const ctx = this.graph.context;
            if (!ctx) throw new Cancelled();
            const helper = await this.getHelper();
            const len = Math.round(HANDOFF_CAPTURE * sr);
            const radius = Math.round(HANDOFF_RADIUS * sr);
            const requestFrame = ctx.currentTime * sr;
            const elementTime = eb.currentTime;
            const cap = await this.call({ type: 'capture', len });
            this.check(job);
            if (this.state !== 'handoff') return;
            const from = cap.from ?? 0;
            const captureEnd = cap.captureEnd ?? 0;
            const expected = expectedCaptureStart({
                elementTime,
                requestFrame,
                captureEnd,
                from,
                sampleRate: sr,
                bias: job.bias,
            });
            const slice = cap.data && cap.data.length >= len ? referenceSlice(job.bRef, expected, len, radius) : null;
            const found = slice && cap.data ? helper.align(cap.data, slice.data, slice.expected, radius) : null;
            if (!slice || !found || found.correlation < MIN_CORRELATION) {
                this.scheduleHandoff(job, 400);
                return;
            }
            const delay = handoffDelay({
                matchSample: slice.start + found.offset,
                from,
                clock: cap.clock ?? 0,
                captureEnd,
                bOffset: cap.bOffset ?? 0,
            });
            job.lastDelay = delay;
            if (delay >= 0 && delay <= max) {
                const res = await this.call({ type: 'handoff', delay });
                this.check(job);
                if (!res.ok) this.scheduleHandoff(job, 300);
                return;
            }
            this.markSelfSeek(eb);
            eb.currentTime = Math.max(0, eb.currentTime + handoffCorrectionSeconds(delay, target, sr));
            this.scheduleHandoff(job, 600);
        } finally {
            job.handoffBusy = false;
        }
    }

    private markSelfSeek(element: HTMLMediaElement) {
        this.selfSeeks.set(element, (this.selfSeeks.get(element) ?? 0) + 1);
        setTimeout(() => {
            const pending = this.selfSeeks.get(element) ?? 0;
            if (pending > 0) this.selfSeeks.set(element, pending - 1);
        }, 1500);
    }

    private liveElement(): HTMLMediaElement | null {
        const job = this.job;
        if (!job) return null;
        return this.state === 'handover' || this.state === 'handoff' ? job.eb : job.ea;
    }

    private onSeeking(element: HTMLMediaElement) {
        const pending = this.selfSeeks.get(element) ?? 0;
        if (pending > 0) {
            this.selfSeeks.set(element, pending - 1);
            return;
        }
        if (!this.node) return;
        const job = this.job;
        if (job && (element === job.ea || element === job.eb) && this.state !== 'tail') {
            this.cancelJob('seek');
            this.flushOnIdle = true;
            return;
        }
        if (element !== this.core?.active) return;
        if (this.state === 'fallback') this.setState('idle');
        this.flushNow();
    }

    private onPause(element: HTMLMediaElement) {
        if (this.selfPauses.delete(element)) return;
        if (!this.node) return;
        const job = this.job;
        if (job && element === this.liveElement() && this.state !== 'tail') {
            if (ENGAGED.has(this.state)) this.post({ type: 'pause', paused: true });
            this.cancelJob('pause');
            this.flushOnIdle = true;
            return;
        }
        if (element === this.core?.active) {
            const delay = this.status?.[STATUS.delay] ?? 0;
            if (delay > 0) this.scheduleFlush(delay);
        }
    }

    private onPlay(element: HTMLMediaElement) {
        if (!this.node) return;
        clearTimeout(this.flushTimer);
        this.flushTimer = undefined;
        const live = this.job && ENGAGED.has(this.state) ? this.liveElement() : this.core?.active;
        if (element === live || ((this.status?.[STATUS.paused] ?? 0) > 0 && !this.job)) {
            this.post({ type: 'pause', paused: false });
        }
    }

    private onRateChange(element: HTMLMediaElement) {
        const job = this.job;
        if (!job || isRealtimeRate(element)) return;
        if ((element === job.ea || element === job.eb) && this.state !== 'tail') this.cancelJob('rate');
    }

    private scheduleFlush(delaySamples: number) {
        clearTimeout(this.flushTimer);
        const sr = this.graph.context?.sampleRate ?? 48_000;
        this.flushTimer = setTimeout(
            () => {
                this.flushTimer = undefined;
                if (this.core?.active.paused) this.flushNow();
            },
            (delaySamples / sr) * 1000 + 30
        );
    }

    private flushNow() {
        if (!this.node) return;
        if (this.status && this.status[STATUS.mode] !== MODE_IDLE) {
            this.flushOnIdle = true;
            return;
        }
        this.post({ type: 'flush' });
    }

    beforeTrackChange(prepared?: PreparedPlayback): void {
        if (prepared?.automix) return;
        if (this.job) this.cancelJob('track change');
        else if (this.state === 'fallback') this.setState('idle');
        this.flushNow();
    }

    private abortJob(job: Job, engaged: boolean, quiet: boolean) {
        job.cancelled = true;
        job.fetches.abort();
        clearTimeout(job.handoffTimer);
        this.job = null;
        if (engaged && !quiet) this.post({ type: 'abort' });
        else this.post({ type: 'clear' });
    }

    cancelJob(reason: string, permanent = false): void {
        const job = this.job;
        if (!job) {
            if (this.state !== 'idle' && this.state !== 'fallback') this.setState('idle');
            return;
        }
        this.abortJob(job, ENGAGED.has(this.state) || this.state === 'tail', false);
        if (permanent) this.failedPairs.add(job.pairKey);
        this.setState(permanent ? 'fallback' : 'idle');
        if (reason !== 'seek' && reason !== 'stale' && reason !== 'pause') this.revokeBlobs(this.keepIds());
    }

    private failJob(job: Job, permanent: boolean, engineIdle = false) {
        if (this.job !== job) return;
        this.abortJob(job, ENGAGED.has(this.state), engineIdle);
        if (permanent) this.failedPairs.add(job.pairKey);
        this.setState('fallback');
        this.revokeBlobs(this.keepIds(job.b.id));
    }

    private keepIds(...extra: string[]): Set<string> {
        const ids = new Set(extra);
        const core = this.core;
        if (core?.track) ids.add(core.track.id);
        if (this.job) {
            ids.add(this.job.a.id);
            ids.add(this.job.b.id);
        }
        const next = this.candidate()?.entry.track;
        if (next && core?.preloader.get(next.id)) ids.add(next.id);
        return ids;
    }

    dropSource(trackId: string): void {
        if (this.job && (this.job.a.id === trackId || this.job.b.id === trackId)) this.cancelJob('source');
        const entry = this.blobs.get(trackId);
        if (!entry) return;
        const url = entry.url;
        if (url && this.core?.elements.some((element) => element.src === url)) return;
        if (url && entry.owned) releaseMediaUrl(url);
        this.blobs.delete(trackId);
    }

    private revokeBlobs(keep: Set<string>) {
        const core = this.core;
        for (const [id, entry] of this.blobs) {
            if (keep.has(id)) continue;
            const url = entry.url;
            if (url && core?.elements.some((element) => element.src === url)) continue;
            if (url && entry.owned) {
                if (core?.preloader.get(id)?.url === url) core.preloader.discard(id);
                releaseMediaUrl(url);
            }
            this.blobs.delete(id);
        }
    }

    debugState() {
        return {
            support: this.support,
            enabled: this.isEnabled(),
            state: this.state,
            engine: !!this.node,
            inGraph: this.ownsGraph(),
            plan: this.job?.plan ?? null,
            status: this.status ? [...this.status] : null,
            latencyBias: this.latencyBias,
        };
    }
}
