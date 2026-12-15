export interface SegueExports {
    memory: WebAssembly.Memory;
    segue_alloc(len: number): number;
    segue_free(ptr: number, len: number): void;
    segue_blob_ptr(blob: number): number;
    segue_blob_len(blob: number): number;
    segue_blob_free(blob: number): void;
    segue_analysis_version(): number;
    segue_plan_version(): number;
    segue_max_block(): number;
    segue_analyzer_new(sampleRate: number, channels: number): number;
    segue_analyzer_reserve(handle: number, seconds: number): void;
    segue_analyzer_input(handle: number, frames: number): number;
    segue_analyzer_push(handle: number, frames: number): void;
    segue_analyzer_finish(handle: number): number;
    segue_analyzer_free(handle: number): void;
    segue_analysis_json(ptr: number, len: number): number;
    segue_plan(aPtr: number, aLen: number, bPtr: number, bLen: number, oPtr: number, oLen: number): number;
    segue_plan_json(ptr: number, len: number): number;
    segue_plan_eval(ptr: number, len: number, kind: number, t: number): number;
    segue_align(
        live: number,
        liveLen: number,
        reference: number,
        refLen: number,
        expected: number,
        radius: number,
        out: number
    ): number;
}

export interface AnalysisSummary {
    bpm: number;
    duration: number;
    [key: string]: unknown;
}

export interface PlanSummary {
    technique: string;
    beatmatched: boolean;
    bars: number;
    aStart: number;
    aEnd: number;
    bStart: number;
    handover: number;
    handoverB: number;
    duration: number;
    endB: number;
    tempoRatio: number;
    aNeed: [number, number];
    bNeed: [number, number];
}

export interface AlignResult {
    offset: number;
    confidence: number;
    correlation: number;
}

export interface Analyzer {
    push(planar: readonly Float32Array[]): void;
    finish(): Uint8Array<ArrayBuffer> | null;
    free(): void;
}

interface Slot {
    ptr: number;
    len: number;
}

export type WasmSource = WebAssembly.Module | BufferSource;

const instantiate = async (source: WasmSource): Promise<WebAssembly.Instance> => {
    if (source instanceof WebAssembly.Module) return WebAssembly.instantiate(source, {});
    return (await WebAssembly.instantiate(source, {})).instance;
};

export class SegueWasm {
    readonly x: SegueExports;

    static async create(source: WasmSource): Promise<SegueWasm> {
        return new SegueWasm(await instantiate(source));
    }

    constructor(instance: WebAssembly.Instance) {
        this.x = instance.exports as unknown as SegueExports;
    }

    private get buffer(): ArrayBuffer {
        return this.x.memory.buffer;
    }

    get analysisVersion(): number {
        return this.x.segue_analysis_version();
    }

    get planVersion(): number {
        return this.x.segue_plan_version();
    }

    private put(bytes: Uint8Array): Slot {
        const len = bytes.byteLength;
        const ptr = this.x.segue_alloc(len);
        new Uint8Array(this.buffer, ptr, len).set(bytes);
        return { ptr, len };
    }

    private take(blob: number): Uint8Array<ArrayBuffer> | null {
        if (!blob) return null;
        const ptr = this.x.segue_blob_ptr(blob);
        const len = this.x.segue_blob_len(blob);
        const out = new Uint8Array(this.buffer, ptr, len).slice();
        this.x.segue_blob_free(blob);
        return out;
    }

    private takeJson<T>(blob: number): T | null {
        const bytes = this.take(blob);
        return bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as T) : null;
    }

    private withBytes<T>(list: readonly Uint8Array[], fn: (slots: Slot[]) => T): T {
        const slots = list.map((bytes) => this.put(bytes));
        try {
            return fn(slots);
        } finally {
            for (const slot of slots) this.x.segue_free(slot.ptr, slot.len);
        }
    }

    createAnalyzer(sampleRate: number, channels: number, seconds = 0): Analyzer {
        const x = this.x;
        const count = Math.max(1, Math.min(2, channels));
        let handle = x.segue_analyzer_new(sampleRate, count);
        if (seconds > 0) x.segue_analyzer_reserve(handle, seconds);
        return {
            push: (planar) => {
                const first = planar[0];
                if (!handle || !first) return;
                const step = 65536;
                for (let offset = 0; offset < first.length; offset += step) {
                    const frames = Math.min(step, first.length - offset);
                    const ptr = x.segue_analyzer_input(handle, frames);
                    const view = new Float32Array(this.buffer, ptr, frames * count);
                    for (let c = 0; c < count; c++) {
                        const source = planar[Math.min(c, planar.length - 1)] ?? first;
                        view.set(source.subarray(offset, offset + frames), c * frames);
                    }
                    x.segue_analyzer_push(handle, frames);
                }
            },
            finish: () => {
                if (!handle) return null;
                const bytes = this.take(x.segue_analyzer_finish(handle));
                x.segue_analyzer_free(handle);
                handle = 0;
                return bytes;
            },
            free: () => {
                if (handle) x.segue_analyzer_free(handle);
                handle = 0;
            },
        };
    }

    analysisJson(bytes: Uint8Array): AnalysisSummary | null {
        return this.withBytes([bytes], ([a]) =>
            this.takeJson<AnalysisSummary>(this.x.segue_analysis_json(a!.ptr, a!.len))
        );
    }

    plan(a: Uint8Array, b: Uint8Array, options: Uint8Array): Uint8Array<ArrayBuffer> | null {
        return this.withBytes([a, b, options], ([sa, sb, so]) =>
            this.take(this.x.segue_plan(sa!.ptr, sa!.len, sb!.ptr, sb!.len, so!.ptr, so!.len))
        );
    }

    planJson(bytes: Uint8Array): PlanSummary | null {
        return this.withBytes([bytes], ([p]) => this.takeJson<PlanSummary>(this.x.segue_plan_json(p!.ptr, p!.len)));
    }

    planEval(bytes: Uint8Array, kind: number, t: number): number {
        return this.withBytes([bytes], ([p]) => this.x.segue_plan_eval(p!.ptr, p!.len, kind, t));
    }

    align(live: Float32Array, reference: Float32Array, expected: number, radius: number): AlignResult | null {
        const x = this.x;
        const liveBytes = live.length * 4;
        const refBytes = reference.length * 4;
        const lp = x.segue_alloc(liveBytes);
        const rp = x.segue_alloc(refBytes);
        const op = x.segue_alloc(24);
        try {
            new Float32Array(this.buffer, lp, live.length).set(live);
            new Float32Array(this.buffer, rp, reference.length).set(reference);
            if (!x.segue_align(lp, live.length, rp, reference.length, expected, radius, op)) return null;
            const out = new Float64Array(this.buffer, op, 3);
            return { offset: out[0] ?? 0, confidence: out[1] ?? 0, correlation: out[2] ?? 0 };
        } finally {
            x.segue_free(lp, liveBytes);
            x.segue_free(rp, refBytes);
            x.segue_free(op, 24);
        }
    }
}
