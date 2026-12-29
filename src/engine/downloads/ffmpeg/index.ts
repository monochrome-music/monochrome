import coreURL from '@ffmpeg/core?url';
import wasmURL from '@ffmpeg/core/wasm?url';
import { FfmpegError } from '../errors';
import type { FfmpegJob, FfmpegMessage, FfmpegStage } from './protocol';

export interface FfmpegProgress {
    stage: FfmpegStage;
    percent: number | null;
}

interface FfmpegOptions {
    args: readonly string[];
    output: { name: string; mime: string };
    signal?: AbortSignal;
    onProgress?: (progress: FfmpegProgress) => void;
    onLog?: (line: string) => void;
}

const STALL_MS = 90_000;

const MAX_WORKERS = 2;
const CORE_TIMEOUT_MS = 120_000;

let workers = 0;
const waiting: (() => void)[] = [];

const acquireWorker = async (signal?: AbortSignal): Promise<void> => {
    if (workers >= MAX_WORKERS) {
        await new Promise<void>((resolve, reject) => {
            const start = () => {
                signal?.removeEventListener('abort', cancel);
                resolve();
            };
            const cancel = () => {
                waiting.splice(waiting.indexOf(start), 1);
                reject(new FfmpegError('FFMPEG aborted'));
            };
            waiting.push(start);
            signal?.addEventListener('abort', cancel, { once: true });
        });
        return;
    }
    workers += 1;
};

const releaseWorker = () => {
    const next = waiting.shift();
    if (next) next();
    else workers -= 1;
};

const absolute = (url: string) => new URL(url, self.location.href).href;

const toBlobURL = async (url: string, type: string): Promise<string> => {
    const response = await fetch(url, { signal: AbortSignal.timeout(CORE_TIMEOUT_MS) });
    if (!response.ok) throw new FfmpegError(`FFmpeg core failed to load (${response.status})`);
    const bytes = await response.blob();
    const magic = new Uint8Array(await bytes.slice(0, 2).arrayBuffer());
    const gzipped = magic[0] === 0x1f && magic[1] === 0x8b;
    const data = gzipped
        ? await new Response(bytes.stream().pipeThrough(new DecompressionStream('gzip'))).blob()
        : bytes;
    return URL.createObjectURL(new Blob([data], { type }));
};

const once = (load: () => Promise<string>) => {
    let pending: Promise<string> | null = null;
    return () =>
        (pending ??= load().catch((error: unknown) => {
            pending = null;
            throw error;
        }));
};

const resolveCoreURL = once(() => toBlobURL(absolute(coreURL), 'text/javascript'));
const resolveWasmURL = once(() => toBlobURL(absolute(wasmURL), 'application/wasm'));

const runWorker = async (input: Blob, { args, output, signal, onProgress, onLog }: FfmpegOptions): Promise<Blob> => {
    if (signal?.aborted) throw new FfmpegError('FFMPEG aborted');
    const [buffer, core, wasm] = await Promise.all([input.arrayBuffer(), resolveCoreURL(), resolveWasmURL()]);
    const worker = new Worker(new URL('./ffmpeg.worker.ts', import.meta.url), { type: 'module' });
    return new Promise<Blob>((resolve, reject) => {
        let stall: ReturnType<typeof setTimeout> | undefined;
        const finish = () => {
            clearTimeout(stall);
            signal?.removeEventListener('abort', onAbort);
            worker.terminate();
        };
        const watch = () => {
            clearTimeout(stall);
            stall = setTimeout(() => {
                finish();
                reject(new FfmpegError('FFmpeg stalled'));
            }, STALL_MS);
        };
        const onAbort = () => {
            finish();
            reject(new FfmpegError('FFMPEG aborted'));
        };
        signal?.addEventListener('abort', onAbort, { once: true });
        worker.onmessage = ({ data }: MessageEvent<FfmpegMessage>) => {
            watch();
            if (data.type === 'log') onLog?.(data.message);
            else if (data.type === 'progress') onProgress?.({ stage: data.stage, percent: data.percent });
            else if (data.type === 'complete') {
                finish();
                resolve(data.blob);
            } else {
                finish();
                reject(new FfmpegError(data.message));
            }
        };
        worker.onerror = (event) => {
            finish();
            reject(new FfmpegError(event.message || 'FFmpeg worker crashed'));
        };
        const job: FfmpegJob = { input: buffer, args, output, coreURL: core, wasmURL: wasm };
        watch();
        worker.postMessage(job, [buffer]);
    });
};

export const runFfmpeg = async (input: Blob, options: FfmpegOptions): Promise<Blob> => {
    if (options.signal?.aborted) throw new FfmpegError('FFMPEG aborted');
    await acquireWorker(options.signal);
    try {
        return await runWorker(input, options);
    } finally {
        releaseWorker();
    }
};
