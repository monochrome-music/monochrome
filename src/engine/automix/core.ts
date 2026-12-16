import { isIos, isSafari } from '@/engine/audio/platform';
import type { Track } from '@/engine/types';

export const SIMD_PROBE = new Uint8Array([
    0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
]);

export const MODE_IDLE = 0;

export const EV_ENGAGED = 1;
export const EV_ENGAGE_FAILED = 1 << 1;
export const EV_HANDOVER_DUE = 1 << 2;
export const EV_HANDOFF_READY = 1 << 3;
export const EV_HANDOFF_DONE = 1 << 4;
export const EV_HANDOFF_FAILED = 1 << 5;
export const EV_ABORTED = 1 << 6;
export const EV_STARVED = 1 << 7;
export const EV_FORCED_SPLICE = 1 << 8;
export const EV_IDLE = 1 << 9;

export const STATUS = {
    mode: 0,
    mix: 1,
    clock: 2,
    frame: 3,
    residual: 4,
    bOffset: 5,
    bIdentity: 6,
    delay: 7,
    reduction: 8,
    paused: 9,
    frozen: 10,
    bRate: 11,
    aActive: 12,
    bActive: 13,
    captureEnd: 14,
    transients: 15,
} as const;

export const STATUS_LEN = 16;

export const PLAN_EVAL = { bPosition: 0, liveBPosition: 1, bRate: 2, identityTime: 3 } as const;

export const TECHNIQUE_BITS = {
    'bass-swap-blend': 1,
    'filter-sweep': 2,
    'echo-out': 4,
    'downbeat-cut': 8,
    'short-blend': 16,
    crossfade: 32,
} as const;

export const AUTOMIX_STYLES = ['auto', 'smooth', 'quick'] as const;
export type AutomixStyle = (typeof AUTOMIX_STYLES)[number];

interface StyleLimits {
    maxBlendSeconds: number;
    maxBSkip: number;
    allow: number;
}

export const STYLE_LIMITS: Record<AutomixStyle, StyleLimits> = {
    auto: { maxBlendSeconds: 72, maxBSkip: 45, allow: 0x3f },
    smooth: { maxBlendSeconds: 96, maxBSkip: 60, allow: 0x3f & ~TECHNIQUE_BITS['downbeat-cut'] },
    quick: { maxBlendSeconds: 24, maxBSkip: 30, allow: 0x3f },
};

export const MAX_STRETCH = 0.08;
export const GENTLE_STRETCH = 0.02;
export const MAX_DELAY_SECONDS = 0.25;

export interface NavigatorInfo {
    userAgent?: string;
    hardwareConcurrency?: number;
    deviceMemory?: number;
    userAgentData?: { mobile?: boolean };
}

export interface WindowInfo {
    AudioContext?: unknown;
    webkitAudioContext?: unknown;
    AudioWorkletNode?: unknown;
    WebAssembly?: { instantiate?: unknown; validate?: (bytes: BufferSource) => boolean };
}

export type UnsupportedReason =
    'no-window' | 'mobile' | 'webkit' | 'audio-worklet' | 'webassembly' | 'wasm-simd' | 'cpu' | 'memory';

export type AutomixSupport = { supported: true; reason: null } | { supported: false; reason: UnsupportedReason };

export const isMobileEnvironment = (nav: NavigatorInfo, isIos = false): boolean => {
    if (isIos || nav.userAgentData?.mobile === true) return true;
    const ua = String(nav.userAgent ?? '').toLowerCase();
    return /android|iphone|ipad|ipod|mobile|silk|kindle|opera mini|iemobile|webos|blackberry/.test(ua);
};

export const isWebKitEngine = (nav: NavigatorInfo, isSafari = false): boolean => {
    if (isSafari) return true;
    const ua = String(nav.userAgent ?? '').toLowerCase();
    return ua.includes('applewebkit') && !/chrome|chromium|crios|edg|android/.test(ua);
};

const unsupported = (reason: UnsupportedReason): AutomixSupport => ({ supported: false, reason });

export const detectAutomixSupport = ({
    win,
    nav,
    isIos = false,
    isSafari = false,
    desktop = false,
}: {
    win: WindowInfo;
    nav: NavigatorInfo;
    isIos?: boolean;
    isSafari?: boolean;
    desktop?: boolean;
}): AutomixSupport => {
    if (isMobileEnvironment(nav, isIos)) return unsupported('mobile');
    if (!desktop && isWebKitEngine(nav, isSafari)) return unsupported('webkit');
    const Ctx = win.AudioContext ?? win.webkitAudioContext;
    if (typeof Ctx !== 'function' || typeof win.AudioWorkletNode !== 'function') return unsupported('audio-worklet');
    const proto = (Ctx as { prototype?: object }).prototype;
    if (!proto || !('audioWorklet' in proto)) return unsupported('audio-worklet');
    const wasm = win.WebAssembly;
    if (!wasm || typeof wasm.instantiate !== 'function' || typeof wasm.validate !== 'function') {
        return unsupported('webassembly');
    }
    try {
        if (!wasm.validate(SIMD_PROBE)) return unsupported('wasm-simd');
    } catch {
        return unsupported('wasm-simd');
    }
    if (!(Number(nav.hardwareConcurrency ?? 0) >= 4)) return unsupported('cpu');
    if (nav.deviceMemory !== undefined && nav.deviceMemory !== null && !(Number(nav.deviceMemory) >= 4)) {
        return unsupported('memory');
    }
    return { supported: true, reason: null };
};

let support: AutomixSupport | null = null;

export const getAutomixSupport = (): AutomixSupport => {
    support ??=
        typeof window === 'undefined' || typeof navigator === 'undefined'
            ? unsupported('no-window')
            : detectAutomixSupport({
                  win: window as WindowInfo,
                  nav: navigator as NavigatorInfo,
                  isIos,
                  isSafari,
                  desktop: '__TAURI_INTERNALS__' in window,
              });
    return support;
};

export const decodeBudgetBytes = (nav: NavigatorInfo): number => {
    const memory = Number(nav.deviceMemory);
    return Number.isFinite(memory) && memory >= 8 ? 300 * 1024 * 1024 : 180 * 1024 * 1024;
};

export const fitsDecodeBudget = (seconds: number, sampleRate: number, channels: number, budget: number): boolean =>
    Number.isFinite(seconds) && seconds > 0 && seconds * sampleRate * Math.max(1, channels) * 4 <= budget;

export const splitReplayGain = (
    curvedVolume: number,
    rgScale: number,
    sleepFade = 1
): { volume: number; gain: number } => {
    const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
    const scale = Number.isFinite(rgScale) && rgScale > 0 ? rgScale : 1;
    const base = clamp01(curvedVolume * sleepFade);
    const effective = clamp01(curvedVolume * scale * sleepFade);
    if (base <= 0) return { volume: 0, gain: Math.min(scale, 8) };
    return { volume: base, gain: Math.min(8, effective / base) };
};

export interface PlanOptionsInput {
    style?: AutomixStyle;
    aEarliest?: number;
    maxStretch?: number;
    crossfadeSeconds?: number;
    aGainDb?: number;
    bGainDb?: number;
    maxBSkip?: number;
    maxBlendSeconds?: number;
    allow?: number;
}

export const encodePlanOptions = (options: PlanOptionsInput = {}): Uint8Array<ArrayBuffer> => {
    const style = STYLE_LIMITS[options.style ?? 'auto'];
    const buffer = new ArrayBuffer(49);
    const view = new DataView(buffer);
    view.setFloat64(0, Math.max(0, Number(options.aEarliest) || 0), true);
    view.setFloat64(8, Number.isFinite(options.maxStretch) ? (options.maxStretch as number) : MAX_STRETCH, true);
    view.setFloat64(16, Number(options.crossfadeSeconds) || 6, true);
    view.setFloat32(24, Number(options.aGainDb) || 0, true);
    view.setFloat32(28, Number(options.bGainDb) || 0, true);
    view.setFloat64(32, options.maxBSkip ?? style.maxBSkip, true);
    view.setFloat64(40, options.maxBlendSeconds ?? style.maxBlendSeconds, true);
    view.setUint8(48, (options.allow ?? style.allow) & 0x3f);
    return new Uint8Array(buffer);
};

export const gainToDb = (gain: number): number => (gain > 0 ? 20 * Math.log10(gain) : -60);

export const needWindow = (
    need: readonly [number, number],
    sampleRate: number,
    totalFrames: number
): { start: number; frames: number } => {
    const start = Math.max(0, Math.floor(need[0] * sampleRate));
    const end = Math.max(start, Math.min(totalFrames, Math.ceil(need[1] * sampleRate)));
    return { start, frames: end - start };
};

export const monoRange = (channels: readonly Float32Array[], start: number, frames: number): Float32Array => {
    const out = new Float32Array(Math.max(0, frames));
    const [left, right] = channels;
    if (!left) return out;
    const end = Math.min(left.length, start + frames);
    for (let i = Math.max(0, start); i < end; i++) {
        out[i - start] = right ? 0.5 * ((left[i] ?? 0) + (right[i] ?? 0)) : (left[i] ?? 0);
    }
    return out;
};

export interface Reference {
    base: number;
    data: Float32Array;
}

export interface ReferenceSlice {
    start: number;
    data: Float32Array;
    expected: number;
}

export const referenceSlice = (
    ref: Reference,
    expected: number,
    len: number,
    radius: number
): ReferenceSlice | null => {
    const refStart = Math.max(ref.base, Math.round(expected) - radius);
    const localStart = refStart - ref.base;
    if (localStart >= ref.data.length) return null;
    const localEnd = Math.min(ref.data.length, localStart + len + 2 * radius + 1);
    if (localEnd - localStart < len + 1) return null;
    return { start: refStart, data: ref.data.subarray(localStart, localEnd), expected: expected - refStart };
};

export const expectedCaptureStart = ({
    elementTime,
    requestFrame,
    captureEnd,
    from,
    sampleRate,
    bias = 0,
}: {
    elementTime: number;
    requestFrame: number;
    captureEnd: number;
    from: number;
    sampleRate: number;
    bias?: number;
}): number => elementTime * sampleRate + (captureEnd - requestFrame) - (captureEnd - from) - bias;

export const handoffDelay = ({
    matchSample,
    from,
    clock,
    captureEnd,
    bOffset,
}: {
    matchSample: number;
    from: number;
    clock: number;
    captureEnd: number;
    bOffset: number;
}): number => Math.round(matchSample - from - (clock - captureEnd) - bOffset);

export const handoffCorrectionSeconds = (delay: number, targetSamples: number, sampleRate: number): number =>
    (targetSamples - delay) / sampleRate;

export const clockAt = (status: ArrayLike<number>, nowFrame: number): number => {
    const clock = status[STATUS.clock] ?? 0;
    if ((status[STATUS.frozen] ?? 0) > 0 || (status[STATUS.paused] ?? 0) > 0) return clock;
    return clock + Math.max(0, nowFrame - (status[STATUS.captureEnd] ?? 0));
};

export const isAutomixTrack = (track: Track | null | undefined): track is Track =>
    !!track && !track.unavailable && (track.source.type === 'catalog' || track.source.type === 'local');

export const analysisCacheKey = (trackId: string, version: number): string => `${trackId}:${version}`;

const EVENT_NAMES: [number, string][] = [
    [EV_ENGAGED, 'engaged'],
    [EV_ENGAGE_FAILED, 'engage-failed'],
    [EV_HANDOVER_DUE, 'handover-due'],
    [EV_HANDOFF_READY, 'handoff-ready'],
    [EV_HANDOFF_DONE, 'handoff-done'],
    [EV_HANDOFF_FAILED, 'handoff-failed'],
    [EV_ABORTED, 'aborted'],
    [EV_STARVED, 'starved'],
    [EV_FORCED_SPLICE, 'forced-splice'],
    [EV_IDLE, 'idle'],
];

export const eventNames = (events: number): string[] =>
    EVENT_NAMES.filter(([bit]) => events & bit).map(([, name]) => name);
