import { beforeAll, describe, expect, it } from 'vitest';
import { createAnalysisHost, type AnalysisReply } from './analysis-host';
import { PLAN_EVAL, encodePlanOptions, monoRange, referenceSlice } from './core';
import { SegueWasm } from './wasm';

const SR = 44100;
const fsModule = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ fsModule)) as {
    readFileSync(file: string): Uint8Array<ArrayBuffer>;
};
const wasmBytes = readFileSync(`${(import.meta as { dirname?: string }).dirname}/segue.wasm`);

const seeded = (seed: number) => {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296 - 0.5;
    };
};

const synthTrack = ({ bpm, seconds, root, seed }: { bpm: number; seconds: number; root: number; seed: number }) => {
    const n = Math.floor(seconds * SR);
    const left = new Float32Array(n);
    const right = new Float32Array(n);
    const rand = seeded(seed);
    const beat = (60 / bpm) * SR;
    const beats = Math.floor(n / beat);
    for (let b = 0; b < beats; b++) {
        const start = Math.round(b * beat);
        const accent = b % 4 === 0 ? 1 : 0.75;
        for (let i = 0; i < 0.18 * SR && start + i < n; i++) {
            const t = i / SR;
            const f = 50 + 70 * Math.exp(-t * 30);
            const v = accent * 0.8 * Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 18);
            left[start + i]! += v;
            right[start + i]! += v;
        }
        const hat = Math.round(start + beat / 2);
        for (let i = 0; i < 0.04 * SR && hat + i < n; i++) {
            const v = 0.18 * rand() * Math.exp((-i / SR) * 90);
            left[hat + i]! += v;
            right[hat + i]! -= v;
        }
    }
    const bar = beat * 4;
    const progression = [0, 5, 7, 3];
    for (let i = 0; i < n; i++) {
        const semis = progression[Math.floor(i / bar) % 4]!;
        const f = root * Math.pow(2, semis / 12);
        const t = i / SR;
        const pad = 0.06 * (Math.sin(2 * Math.PI * f * 2 * t) + Math.sin(2 * Math.PI * f * 2.52 * t));
        const bass = 0.2 * Math.sin(2 * Math.PI * f * t);
        left[i]! += pad + bass;
        right[i]! += pad * 0.9 + bass;
    }
    return [left, right] as const;
};

describe('segue wasm', () => {
    let module: WebAssembly.Module;
    let wasm: SegueWasm;

    beforeAll(async () => {
        module = await WebAssembly.compile(wasmBytes);
        wasm = await SegueWasm.create(module);
    });

    it('exposes versions', () => {
        expect(wasm.analysisVersion).toBeGreaterThan(0);
        expect(wasm.planVersion).toBeGreaterThan(0);
    });

    it('finds a known lag', () => {
        const rand = seeded(7);
        const ref = new Float32Array(20000).map(() => rand());
        const lag = 1234;
        const live = new Float32Array(4000);
        for (let i = 0; i < live.length; i++) live[i] = ref[lag + i]! * 0.7 + rand() * 0.02;
        const found = wasm.align(live, ref, 1180, 300);
        expect(found?.offset).toBeCloseTo(lag, 2);
        expect(found?.correlation).toBeGreaterThan(0.95);
    });

    it('analyses, plans and evaluates a beatmatched transition', () => {
        const analyse = (channels: readonly Float32Array[]) => {
            const analyzer = wasm.createAnalyzer(SR, 2, channels[0]!.length / SR);
            const step = 8 * SR;
            for (let offset = 0; offset < channels[0]!.length; offset += step) {
                analyzer.push(channels.map((c) => c.subarray(offset, offset + step)));
            }
            const bytes = analyzer.finish();
            if (!bytes) throw new Error('analysis failed');
            return bytes;
        };
        const a = analyse(synthTrack({ bpm: 124, seconds: 100, root: 55, seed: 1 }));
        const b = analyse(synthTrack({ bpm: 126, seconds: 100, root: 55 * Math.pow(2, 7 / 12), seed: 2 }));
        const aSummary = wasm.analysisJson(a);
        const bSummary = wasm.analysisJson(b);
        expect(Math.abs(aSummary!.bpm - 124)).toBeLessThan(0.5);
        expect(Math.abs(bSummary!.bpm - 126)).toBeLessThan(0.5);
        expect(aSummary!.duration).toBeCloseTo(100, 1);

        const plan = wasm.plan(a, b, encodePlanOptions({ aEarliest: 20, crossfadeSeconds: 6 }));
        expect(plan).not.toBeNull();
        const json = wasm.planJson(plan!)!;
        expect(json.beatmatched).toBe(true);
        expect(json.aStart).toBeGreaterThanOrEqual(20);
        expect(json.aEnd).toBeLessThanOrEqual(100.5);
        expect(json.duration).toBeGreaterThan(4);
        expect(json.aNeed[0]).toBeLessThan(json.aStart);
        expect(json.bNeed[1]).toBeGreaterThan(json.endB);
        expect(Math.abs(json.tempoRatio * 126 - 124) < 1 || Math.abs(json.tempoRatio * 124 - 126) < 1).toBe(true);

        const identity = wasm.planEval(plan!, PLAN_EVAL.identityTime, 0);
        expect(identity).toBeGreaterThan(0);
        const late = identity + 2;
        const bPosition = wasm.planEval(plan!, PLAN_EVAL.bPosition, late);
        expect(wasm.planEval(plan!, PLAN_EVAL.liveBPosition, late)).toBeCloseTo(bPosition, 3);
        expect(wasm.planEval(plan!, PLAN_EVAL.bRate, late)).toBeCloseTo(1, 3);

        const strict = wasm.plan(a, b, encodePlanOptions({ aEarliest: 20, maxStretch: 0.001, allow: 32 }));
        if (strict) expect(wasm.planJson(strict)!.beatmatched).toBe(false);
    });

    it('aligns reference slices from decoded audio against themselves', () => {
        const [left, right] = synthTrack({ bpm: 128, seconds: 12, root: 61.7, seed: 4 });
        const ref = { base: SR, data: monoRange([left, right], SR, 8 * SR) };
        const len = SR / 2;
        const truth = 4 * SR + 321;
        const live = monoRange([left, right], truth, len);
        const slice = referenceSlice(ref, truth - 2000, len, 0.15 * SR)!;
        const found = wasm.align(live, slice.data, slice.expected, 0.15 * SR)!;
        expect(slice.start + found.offset).toBeCloseTo(truth, 2);
    });

    it('analyses chunks through the worker host', async () => {
        const replies: AnalysisReply[] = [];
        const host = createAnalysisHost((reply) => replies.push(reply));
        const last = () => replies[replies.length - 1]!;
        await host({ type: 'analyze-begin', id: 9, sampleRate: SR, channels: 2 });
        expect(last()).toMatchObject({ type: 'error', id: 9 });
        await host({ type: 'init', id: 1, bytes: wasmBytes.buffer.slice(0) as ArrayBuffer });
        expect(last()).toEqual({ type: 'ready', id: 1, version: wasm.analysisVersion });
        const [left, right] = synthTrack({ bpm: 120, seconds: 40, root: 49, seed: 3 });
        await host({ type: 'analyze-begin', id: 2, sampleRate: SR, channels: 2, seconds: 40 });
        expect(last()).toEqual({ type: 'ok', id: 2 });
        const step = 8 * SR;
        for (let offset = 0; offset < left.length; offset += step) {
            await host({
                type: 'analyze-chunk',
                id: 2,
                channels: [left.slice(offset, offset + step), right.slice(offset, offset + step)],
            });
            expect(last()).toEqual({ type: 'ok', id: 2 });
        }
        await host({ type: 'analyze-end', id: 2 });
        const result = last();
        expect(result.type).toBe('analysis');
        if (result.type !== 'analysis') return;
        expect(result.bytes).toBeInstanceOf(Uint8Array);
        expect(Math.abs(result.summary!.bpm - 120)).toBeLessThan(0.5);
        await host({ type: 'analyze-end', id: 3 });
        expect(last()).toMatchObject({ type: 'error', id: 3 });
        await host({ type: 'analyze-begin', id: 4, sampleRate: SR, channels: 2 });
        await host({ type: 'analyze-cancel', id: 4 });
        await host({ type: 'analyze-end', id: 4 });
        expect(last()).toMatchObject({ type: 'error', id: 4 });
    });
});

interface Processor {
    port: { onmessage: ((event: { data: unknown }) => void) | null };
    process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean;
}

type ProcessorCtor = new (options: { processorOptions: { module: WebAssembly.Module } }) => Processor;

describe('segue worklet', () => {
    it('boots from a compiled module, passes audio through and answers capture requests', async () => {
        const messages: Record<string, unknown>[] = [];
        const registry = new Map<string, ProcessorCtor>();
        const scope = globalThis as Record<string, unknown>;
        scope.sampleRate = SR;
        scope.currentFrame = 0;
        scope.registerProcessor = (name: string, ctor: ProcessorCtor) => registry.set(name, ctor);
        scope.AudioWorkletProcessor = class {
            readonly port = {
                onmessage: null,
                postMessage: (data: Record<string, unknown>) => messages.push(data),
            };
        };
        await import('./engine.worklet');
        const Ctor = registry.get('monochrome-segue')!;
        const node = new Ctor({ processorOptions: { module: await WebAssembly.compile(wasmBytes) } });
        const send = (data: Record<string, unknown>) => node.port.onmessage?.({ data });
        const block = () => {
            const input = [new Float32Array(128).fill(0.25), new Float32Array(128).fill(0.25)];
            const output = [new Float32Array(128), new Float32Array(128)];
            expect(node.process([input], [output])).toBe(true);
            scope.currentFrame = (scope.currentFrame as number) + 128;
            return output;
        };

        expect(block()[0]![127]).toBeCloseTo(0.25, 3);
        send({ type: 'gain', value: 0.5 });
        await expect.poll(() => messages.find((m) => m.type === 'ready')).toBeTruthy();
        expect(messages.find((m) => m.type === 'ready')).toMatchObject({ sampleRate: SR });

        let out = block();
        for (let i = 0; i < 200; i++) out = block();
        expect(out[0]![127]).toBeCloseTo(0.125, 3);
        expect(out[1]![127]).toBeCloseTo(0.125, 3);

        send({ type: 'status', id: 1 });
        expect(messages.find((m) => m.id === 1)).toMatchObject({ type: 'status' });
        expect((messages.find((m) => m.id === 1)!.status as number[])[0]).toBe(0);
        send({ type: 'engage', id: 2, from: 0, aSample: 0 });
        expect(messages.find((m) => m.id === 2)).toMatchObject({ ok: false });
        send({ type: 'capture', id: 3, len: 4096 });
        const capture = messages.find((m) => m.id === 3)!;
        expect((capture.data as Float32Array).length).toBe(4096);
        expect((capture.data as Float32Array)[4095]).toBeCloseTo(0.25, 3);

        send({ type: 'dispose' });
        expect(node.process([[]], [[new Float32Array(128)]])).toBe(false);
    });
});
