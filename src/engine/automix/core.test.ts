import { beforeEach, describe, expect, it } from 'vitest';
import { getSetting, setSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { Track } from '@/engine/types';
import {
    EV_ENGAGED,
    EV_IDLE,
    STATUS,
    STYLE_LIMITS,
    TECHNIQUE_BITS,
    analysisCacheKey,
    clockAt,
    decodeBudgetBytes,
    detectAutomixSupport,
    encodePlanOptions,
    eventNames,
    expectedCaptureStart,
    fitsDecodeBudget,
    gainToDb,
    handoffCorrectionSeconds,
    handoffDelay,
    isAutomixTrack,
    isMobileEnvironment,
    isWebKitEngine,
    monoRange,
    needWindow,
    referenceSlice,
    splitReplayGain,
    type NavigatorInfo,
    type WindowInfo,
} from './core';

const chromeUa = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';
const desktopNav: NavigatorInfo = { userAgent: chromeUa, hardwareConcurrency: 8, deviceMemory: 8 };

function FakeContext() {}
FakeContext.prototype.audioWorklet = {};
function FakeNode() {}

const desktopWin: WindowInfo = { AudioContext: FakeContext, AudioWorkletNode: FakeNode, WebAssembly };

const detect = (win: WindowInfo, nav: NavigatorInfo, flags: { isIos?: boolean; isSafari?: boolean } = {}) =>
    detectAutomixSupport({ win, nav, ...flags });

describe('detectAutomixSupport', () => {
    it('accepts a capable desktop browser', () => {
        expect(detect(desktopWin, desktopNav)).toEqual({ supported: true, reason: null });
    });

    it('validates the real SIMD probe', () => {
        expect(WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]))).toBe(true);
        expect(detect(desktopWin, desktopNav).supported).toBe(true);
    });

    it('rejects mobile and iOS environments', () => {
        expect(detect(desktopWin, desktopNav, { isIos: true }).reason).toBe('mobile');
        const android = { ...desktopNav, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131 Mobile' };
        expect(detect(desktopWin, android).reason).toBe('mobile');
        expect(isMobileEnvironment({ userAgentData: { mobile: true }, userAgent: '' })).toBe(true);
        expect(isMobileEnvironment(desktopNav)).toBe(false);
    });

    it('rejects Safari and WebKit webviews', () => {
        expect(detect(desktopWin, desktopNav, { isSafari: true }).reason).toBe('webkit');
        const wkwebview = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
        const webkitgtk =
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Safari/605.1.15';
        expect(detect(desktopWin, { ...desktopNav, userAgent: wkwebview }).reason).toBe('webkit');
        expect(detect(desktopWin, { ...desktopNav, userAgent: webkitgtk }).reason).toBe('webkit');
        expect(
            detectAutomixSupport({ win: desktopWin, nav: { ...desktopNav, userAgent: wkwebview }, desktop: true })
                .supported
        ).toBe(true);
        expect(
            detectAutomixSupport({ win: desktopWin, nav: { ...desktopNav, userAgent: webkitgtk }, desktop: true })
                .supported
        ).toBe(true);
        expect(isWebKitEngine({ userAgent: chromeUa })).toBe(false);
        expect(isWebKitEngine({ userAgent: `${chromeUa} Edg/131.0` })).toBe(false);
        expect(
            isWebKitEngine({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0' })
        ).toBe(false);
    });

    it('accepts WebView2 on Windows', () => {
        const webview2 =
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0';
        expect(detect(desktopWin, { ...desktopNav, userAgent: webview2 }).supported).toBe(true);
    });

    it('requires AudioWorklet', () => {
        expect(detect({ ...desktopWin, AudioWorkletNode: undefined }, desktopNav).reason).toBe('audio-worklet');
        function Bare() {}
        expect(detect({ ...desktopWin, AudioContext: Bare }, desktopNav).reason).toBe('audio-worklet');
        expect(
            detect({ ...desktopWin, AudioContext: undefined, webkitAudioContext: FakeContext }, desktopNav).supported
        ).toBe(true);
    });

    it('requires WebAssembly with SIMD', () => {
        expect(detect({ ...desktopWin, WebAssembly: undefined }, desktopNav).reason).toBe('webassembly');
        const noSimd = { instantiate() {}, validate: () => false };
        expect(detect({ ...desktopWin, WebAssembly: noSimd }, desktopNav).reason).toBe('wasm-simd');
        const throws = {
            instantiate() {},
            validate: () => {
                throw new Error('no');
            },
        };
        expect(detect({ ...desktopWin, WebAssembly: throws }, desktopNav).reason).toBe('wasm-simd');
    });

    it('requires four cores', () => {
        expect(detect(desktopWin, { ...desktopNav, hardwareConcurrency: 2 }).reason).toBe('cpu');
        expect(detect(desktopWin, { ...desktopNav, hardwareConcurrency: undefined }).reason).toBe('cpu');
    });

    it('requires 4 GB only when deviceMemory is exposed', () => {
        expect(detect(desktopWin, { ...desktopNav, deviceMemory: 2 }).reason).toBe('memory');
        expect(detect(desktopWin, { userAgent: chromeUa, hardwareConcurrency: 8 }).supported).toBe(true);
    });
});

describe('gain split', () => {
    it('keeps the product equal to the effective volume', () => {
        for (const [curved, scale, sleep] of [
            [0.8, 0.5, 1],
            [0.3, 2.5, 1],
            [1, 1.6, 0.5],
            [0.05, 0.25, 0.9],
        ] as const) {
            const { volume, gain } = splitReplayGain(curved, scale, sleep);
            const effective = Math.max(0, Math.min(1, curved * scale * sleep));
            expect(volume * gain).toBeCloseTo(effective, 6);
            expect(volume).toBeLessThanOrEqual(1);
            expect(gain).toBeLessThanOrEqual(8);
        }
    });

    it('handles silence and invalid scales', () => {
        expect(splitReplayGain(0, 0.5, 1)).toEqual({ volume: 0, gain: 0.5 });
        expect(splitReplayGain(0.5, NaN, 1).gain).toBe(1);
        expect(gainToDb(1)).toBe(0);
        expect(gainToDb(0)).toBe(-60);
        expect(gainToDb(0.5)).toBeCloseTo(-6.0206, 3);
    });
});

describe('plan options', () => {
    it('encodes the 49 byte little-endian layout', () => {
        const bytes = encodePlanOptions({
            aEarliest: 123.5,
            maxStretch: 0.05,
            crossfadeSeconds: 8,
            aGainDb: -3.5,
            bGainDb: 1.25,
            style: 'quick',
        });
        expect(bytes.byteLength).toBe(49);
        const view = new DataView(bytes.buffer);
        expect(view.getFloat64(0, true)).toBe(123.5);
        expect(view.getFloat64(8, true)).toBe(0.05);
        expect(view.getFloat64(16, true)).toBe(8);
        expect(view.getFloat32(24, true)).toBe(-3.5);
        expect(view.getFloat32(28, true)).toBe(1.25);
        expect(view.getFloat64(32, true)).toBe(STYLE_LIMITS.quick.maxBSkip);
        expect(view.getFloat64(40, true)).toBe(STYLE_LIMITS.quick.maxBlendSeconds);
        expect(view.getUint8(48)).toBe(STYLE_LIMITS.quick.allow);
    });

    it('lets explicit values override the style', () => {
        const view = new DataView(encodePlanOptions({ maxBSkip: 10, maxBlendSeconds: 20, allow: 0xff }).buffer);
        expect(view.getFloat64(32, true)).toBe(10);
        expect(view.getFloat64(40, true)).toBe(20);
        expect(view.getUint8(48)).toBe(0x3f);
    });

    it('keeps the smooth style free of hard cuts', () => {
        expect(STYLE_LIMITS.smooth.allow & TECHNIQUE_BITS['downbeat-cut']).toBe(0);
        expect(STYLE_LIMITS.auto.allow & TECHNIQUE_BITS['downbeat-cut']).not.toBe(0);
    });
});

describe('timing math', () => {
    it('accounts for render progress and bias in the expected capture start', () => {
        const sampleRate = 48000;
        const base = {
            elementTime: 100,
            requestFrame: 1_000_000,
            captureEnd: 1_002_048,
            from: 1_002_048 - 48000,
            sampleRate,
        };
        const start = expectedCaptureStart({ ...base, bias: 0 });
        expect(start).toBe(100 * sampleRate + 2048 - 48000);
        expect(expectedCaptureStart({ ...base, bias: 512 })).toBe(start - 512);
    });

    it('matches the engine handoff delay definition', () => {
        const delay = handoffDelay({
            matchSample: 50_000,
            from: 10_000,
            clock: 41_000,
            captureEnd: 34_000,
            bOffset: 30_000,
        });
        expect(delay).toBe(50_000 - 10_000 - 7_000 - 30_000);
        expect(handoffCorrectionSeconds(-4800, 5760, 48000)).toBeCloseTo(0.22, 6);
    });

    it('freezes clock extrapolation when paused', () => {
        const status = new Float64Array(16);
        status[STATUS.clock] = 1000;
        status[STATUS.captureEnd] = 5000;
        expect(clockAt(status, 5600)).toBe(1600);
        expect(clockAt(status, 4000)).toBe(1000);
        status[STATUS.paused] = 1;
        expect(clockAt(status, 9000)).toBe(1000);
    });

    it('keeps reference slices within the reference window', () => {
        const ref = { base: 1000, data: new Float32Array(10_000).map((_, i) => i) };
        const slice = referenceSlice(ref, 5000, 2000, 500);
        expect(slice?.start).toBe(4500);
        expect(slice?.expected).toBe(500);
        expect(slice?.data.length).toBe(2000 + 1001);
        expect(slice?.data[0]).toBe(3500);
        const clamped = referenceSlice(ref, 1100, 2000, 500);
        expect(clamped?.start).toBe(1000);
        expect(clamped?.expected).toBe(100);
        expect(referenceSlice(ref, 10_800, 2000, 500)).toBeNull();
        expect(referenceSlice(ref, 50_000, 2000, 500)).toBeNull();
    });

    it('clamps need windows to the decoded length', () => {
        expect(needWindow([-2, 10], 100, 5000)).toEqual({ start: 0, frames: 1000 });
        expect(needWindow([40, 80], 100, 5000)).toEqual({ start: 4000, frames: 1000 });
    });

    it('downmixes the mono reference', () => {
        const left = new Float32Array([1, 1, 1, 1]);
        const right = new Float32Array([0, 0, 1, -1]);
        expect(Array.from(monoRange([left, right], 1, 3))).toEqual([0.5, 1, 0]);
        expect(Array.from(monoRange([left], 2, 4))).toEqual([1, 1, 0, 0]);
    });

    it('scales the decode budget with device memory', () => {
        expect(decodeBudgetBytes({ deviceMemory: 8 })).toBeGreaterThan(decodeBudgetBytes({ deviceMemory: 4 }));
        expect(fitsDecodeBudget(300, 48000, 2, decodeBudgetBytes({}))).toBe(true);
        expect(fitsDecodeBudget(900, 48000, 2, decodeBudgetBytes({}))).toBe(false);
        expect(fitsDecodeBudget(NaN, 48000, 2, decodeBudgetBytes({}))).toBe(false);
    });
});

const track = (overrides: Partial<Track> = {}): Track => ({
    kind: 'track',
    id: '1',
    title: 'T',
    version: null,
    duration: 200,
    explicit: false,
    isrc: null,
    artist: { id: 'a', name: 'A' },
    artists: [],
    album: null,
    trackNumber: 1,
    discNumber: 1,
    unavailable: false,
    audioQuality: 'LOSSLESS',
    recordingId: null,
    copyrights: [],
    source: { type: 'catalog' },
    ...overrides,
});

describe('track eligibility', () => {
    it('accepts catalog and local music only', () => {
        expect(isAutomixTrack(track())).toBe(true);
        expect(isAutomixTrack(track({ source: { type: 'local', audioUrl: 'blob:x' } }))).toBe(true);
        expect(isAutomixTrack(track({ unavailable: true }))).toBe(false);
        expect(
            isAutomixTrack(
                track({
                    source: {
                        type: 'podcast',
                        audioUrl: 'https://x',
                        mimeType: 'audio/mpeg',
                        feedId: 'f',
                        publishedAt: 0,
                    },
                })
            )
        ).toBe(false);
        expect(isAutomixTrack(null)).toBe(false);
    });

    it('decodes event bit sets and namespaces cache keys', () => {
        expect(eventNames(EV_ENGAGED | EV_IDLE)).toEqual(['engaged', 'idle']);
        expect(analysisCacheKey('42', 3)).toBe('42:3');
    });
});

describe('automix settings', () => {
    beforeEach(() => localStorage.clear());

    it('defaults to off, auto style and tempo matching', () => {
        expect(getSetting(SETTINGS.automix)).toBe(false);
        expect(getSetting(SETTINGS.automixStyle)).toBe('auto');
        expect(getSetting(SETTINGS.automixTempoMatch)).toBe(true);
    });

    it('persists values and rejects unknown styles', () => {
        setSetting(SETTINGS.automix, true);
        setSetting(SETTINGS.automixStyle, 'smooth');
        setSetting(SETTINGS.automixTempoMatch, false);
        expect(getSetting(SETTINGS.automix)).toBe(true);
        expect(getSetting(SETTINGS.automixStyle)).toBe('smooth');
        expect(getSetting(SETTINGS.automixTempoMatch)).toBe(false);
        localStorage.setItem('automix-style', 'wild');
        expect(getSetting(SETTINGS.automixStyle)).toBe('auto');
    });
});
