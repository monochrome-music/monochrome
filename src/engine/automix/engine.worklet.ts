declare const sampleRate: number;
declare const currentFrame: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
    readonly port: MessagePort;
}

interface EngineExports {
    memory: WebAssembly.Memory;
    segue_alloc(len: number): number;
    segue_free(ptr: number, len: number): void;
    segue_max_block(): number;
    segue_engine_new(sampleRate: number): number;
    segue_engine_free(h: number): void;
    segue_engine_io(h: number, index: number): number;
    segue_engine_process(h: number, frames: number, frameIndex: number): void;
    segue_engine_status(h: number): number;
    segue_engine_take_events(h: number): number;
    segue_engine_set_passthrough_gain(h: number, gain: number): void;
    segue_engine_set_deck_gain(h: number, deck: number, gain: number): void;
    segue_engine_load_plan(h: number, ptr: number, len: number): number;
    segue_engine_clear_plan(h: number): void;
    segue_engine_deck_reserve(h: number, deck: number, start: number, frames: number, channels: number): number;
    segue_engine_staging(h: number, frames: number): number;
    segue_engine_deck_write(h: number, deck: number, offset: number, frames: number, channels: number): void;
    segue_engine_ready(h: number): number;
    segue_engine_capture(h: number, from: number, len: number): number;
    segue_engine_capture_ptr(h: number): number;
    segue_engine_capture_end(h: number): number;
    segue_engine_engage(h: number, liveFrame: number, aSample: number): number;
    segue_engine_handoff(h: number, delay: number): number;
    segue_engine_abort(h: number): void;
    segue_engine_force_splice(h: number, delay: number): void;
    segue_engine_flush_delay(h: number): void;
    segue_engine_set_paused(h: number, paused: number): void;
    segue_engine_b_offset(h: number): number;
    segue_engine_clock(h: number): number;
}

interface Message {
    type: string;
    id?: number;
    value?: number;
    deck?: number;
    plan?: Uint8Array;
    start?: number;
    frames?: number;
    channels?: Float32Array[] | number;
    offset?: number;
    from?: number;
    len?: number;
    aSample?: number;
    delay?: number;
    paused?: boolean;
}

const STATUS_LEN = 16;
const POST_INTERVAL = 2048;

const clampGain = (value: unknown) => Math.max(0, Math.min(8, Number(value) || 0));

class SegueProcessor extends AudioWorkletProcessor {
    private x: EngineExports | null = null;
    private h = 0;
    private buffer: ArrayBuffer | null = null;
    private io: Float32Array[] = [];
    private status = new Float64Array(STATUS_LEN);
    private maxBlock = 128;
    private pending: Message[] = [];
    private passGain = 1;
    private passTarget = 1;
    private readonly gainCoef = 1 - Math.exp(-1 / (0.02 * sampleRate));
    private sinceStatus = 0;
    private lastMode = 0;
    private alive = true;

    constructor(options?: { processorOptions?: { module?: WebAssembly.Module; bytes?: ArrayBuffer } }) {
        super();
        this.port.onmessage = (event: MessageEvent<Message>) => this.receive(event.data ?? { type: '' });
        const opts = options?.processorOptions ?? {};
        this.boot(opts.module ?? opts.bytes).catch((error: unknown) => {
            this.port.postMessage({ type: 'error', message: String((error as Error)?.message ?? error) });
        });
    }

    private async boot(source: WebAssembly.Module | ArrayBuffer | undefined) {
        if (!source) throw new Error('missing segue module');
        const instance =
            source instanceof WebAssembly.Module
                ? await WebAssembly.instantiate(source, {})
                : (await WebAssembly.instantiate(source, {})).instance;
        const x = instance.exports as unknown as EngineExports;
        if (!this.alive) return;
        this.x = x;
        this.h = x.segue_engine_new(sampleRate);
        this.maxBlock = x.segue_max_block();
        this.refresh();
        x.segue_engine_set_passthrough_gain(this.h, this.passTarget);
        const queued = this.pending;
        this.pending = [];
        for (const msg of queued) this.handle(msg);
        this.port.postMessage({ type: 'ready', sampleRate, maxBlock: this.maxBlock });
    }

    private refresh() {
        const x = this.x;
        if (!x) return;
        const buffer = x.memory.buffer;
        if (buffer === this.buffer) return;
        this.buffer = buffer;
        this.io = [0, 1, 2, 3].map((i) => new Float32Array(buffer, x.segue_engine_io(this.h, i), this.maxBlock));
        this.status = new Float64Array(buffer, x.segue_engine_status(this.h), STATUS_LEN);
    }

    private receive(msg: Message) {
        if (msg.type === 'gain') this.passTarget = clampGain(msg.value);
        if (!this.h) {
            if (msg.type === 'dispose') this.alive = false;
            else if (msg.type !== 'gain') this.pending.push(msg);
            return;
        }
        this.handle(msg);
    }

    private snapshot(): number[] {
        this.refresh();
        return Array.from(this.status);
    }

    private reply(msg: Message, extra: Record<string, unknown>) {
        this.port.postMessage({ type: msg.type, id: msg.id, status: this.snapshot(), frame: currentFrame, ...extra });
    }

    private handle(msg: Message) {
        const x = this.x;
        const h = this.h;
        if (!x || !h) return;
        switch (msg.type) {
            case 'gain':
                x.segue_engine_set_passthrough_gain(h, this.passTarget);
                break;
            case 'deck-gain':
                x.segue_engine_set_deck_gain(h, msg.deck ?? 0, clampGain(msg.value));
                break;
            case 'load': {
                const bytes = msg.plan ?? new Uint8Array(0);
                const ptr = x.segue_alloc(bytes.byteLength);
                new Uint8Array(x.memory.buffer, ptr, bytes.byteLength).set(bytes);
                const ok = x.segue_engine_load_plan(h, ptr, bytes.byteLength) === 1;
                x.segue_free(ptr, bytes.byteLength);
                this.reply(msg, { ok });
                break;
            }
            case 'reserve': {
                const ok =
                    x.segue_engine_deck_reserve(
                        h,
                        msg.deck ?? 0,
                        msg.start ?? 0,
                        msg.frames ?? 0,
                        Number(msg.channels) || 1
                    ) === 1;
                this.reply(msg, { ok });
                break;
            }
            case 'pcm': {
                const chans = Array.isArray(msg.channels) ? msg.channels : [];
                const left = chans[0];
                if (!left) break;
                const right = chans[Math.min(1, chans.length - 1)] ?? left;
                const n = left.length;
                const ptr = x.segue_engine_staging(h, n);
                const view = new Float32Array(x.memory.buffer, ptr, n * 2);
                view.set(left, 0);
                view.set(right, n);
                x.segue_engine_deck_write(h, msg.deck ?? 0, msg.offset ?? 0, n, chans.length);
                if (msg.id) this.reply(msg, { ready: x.segue_engine_ready(h) === 1 });
                break;
            }
            case 'clear':
                x.segue_engine_clear_plan(h);
                this.reply(msg, {});
                break;
            case 'capture': {
                const end = x.segue_engine_capture_end(h);
                const len = Math.max(1, Math.floor(msg.len ?? 1));
                const from = Number.isFinite(msg.from) ? (msg.from as number) : end - len;
                const got = x.segue_engine_capture(h, from, len);
                const data = new Float32Array(Math.max(0, got));
                if (got > 0) data.set(new Float32Array(x.memory.buffer, x.segue_engine_capture_ptr(h), got));
                this.port.postMessage(
                    {
                        type: 'capture',
                        id: msg.id,
                        data,
                        from,
                        captureEnd: end,
                        clock: x.segue_engine_clock(h),
                        bOffset: x.segue_engine_b_offset(h),
                        status: this.snapshot(),
                        frame: currentFrame,
                    },
                    [data.buffer]
                );
                break;
            }
            case 'engage':
                this.reply(msg, { ok: x.segue_engine_engage(h, msg.from ?? 0, msg.aSample ?? 0) === 1 });
                break;
            case 'handoff':
                this.reply(msg, { ok: x.segue_engine_handoff(h, Math.max(0, Math.round(msg.delay ?? 0))) === 1 });
                break;
            case 'abort':
                x.segue_engine_abort(h);
                this.reply(msg, {});
                break;
            case 'force-splice':
                x.segue_engine_force_splice(h, Math.max(0, Math.round(msg.delay ?? 0)));
                this.reply(msg, {});
                break;
            case 'flush':
                x.segue_engine_flush_delay(h);
                this.reply(msg, {});
                break;
            case 'pause':
                x.segue_engine_set_paused(h, msg.paused ? 1 : 0);
                this.reply(msg, {});
                break;
            case 'status':
                this.reply(msg, {});
                break;
            case 'dispose':
                x.segue_engine_free(h);
                this.h = 0;
                this.x = null;
                this.alive = false;
                break;
            default:
                break;
        }
    }

    private passthrough(input: Float32Array[], output: Float32Array[]) {
        const n = output[0]?.length ?? 0;
        for (let c = 0; c < output.length; c++) {
            const src = input[Math.min(c, input.length - 1)];
            const dst = output[c]!;
            let g = this.passGain;
            for (let i = 0; i < n; i++) {
                g += (this.passTarget - g) * this.gainCoef;
                dst[i] = src ? src[i]! * g : 0;
            }
            if (c === output.length - 1) this.passGain = g;
        }
    }

    process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
        const input = inputs[0] ?? [];
        const output = outputs[0];
        if (!output || output.length === 0) return this.alive;
        const x = this.x;
        if (!x || !this.h) {
            this.passthrough(input, output);
            return this.alive;
        }
        const total = output[0]!.length;
        const left = input[0];
        const right = input[1] ?? left;
        let done = 0;
        while (done < total) {
            const n = Math.min(this.maxBlock, total - done);
            this.refresh();
            const inL = this.io[0]!;
            const inR = this.io[1]!;
            if (left && right) {
                inL.set(left.subarray(done, done + n));
                inR.set(right.subarray(done, done + n));
            } else {
                inL.fill(0, 0, n);
                inR.fill(0, 0, n);
            }
            x.segue_engine_process(this.h, n, currentFrame + done);
            this.refresh();
            output[0]!.set(this.io[2]!.subarray(0, n), done);
            if (output.length > 1) output[1]!.set(this.io[3]!.subarray(0, n), done);
            for (let c = 2; c < output.length; c++) output[c]!.fill(0, done, done + n);
            done += n;
        }
        const events = x.segue_engine_take_events(this.h);
        const mode = this.status[0] ?? 0;
        this.sinceStatus += total;
        if (events || mode !== this.lastMode || (mode !== 0 && this.sinceStatus >= POST_INTERVAL)) {
            this.sinceStatus = 0;
            this.lastMode = mode;
            this.port.postMessage({
                type: 'status',
                events,
                status: Array.from(this.status),
                frame: currentFrame + total,
            });
        }
        return this.alive;
    }
}

registerProcessor('monochrome-segue', SegueProcessor);

export {};
