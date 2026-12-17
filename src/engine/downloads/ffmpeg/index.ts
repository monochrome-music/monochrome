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

const absolute = (url: string) => new URL(url, self.location.href).href;

let wasmBlobURL: Promise<string> | null = null;

const gunzipToURL = async (url: string): Promise<string> => {
    const response = await fetch(url);
    if (!response.ok) throw new FfmpegError(`FFmpeg core failed to load (${response.status})`);
    const bytes = await response.blob();
    const magic = new Uint8Array(await bytes.slice(0, 2).arrayBuffer());
    const gzipped = magic[0] === 0x1f && magic[1] === 0x8b;
    const wasm = gzipped
        ? await new Response(bytes.stream().pipeThrough(new DecompressionStream('gzip'))).blob()
        : bytes;
    return URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
};

const resolveWasmURL = (): Promise<string> => {
    if (!wasmURL.endsWith('.gz')) return Promise.resolve(absolute(wasmURL));
    wasmBlobURL ??= gunzipToURL(absolute(wasmURL)).catch((error: unknown) => {
        wasmBlobURL = null;
        throw error;
    });
    return wasmBlobURL;
};

export const runFfmpeg = async (
    input: Blob,
    { args, output, signal, onProgress, onLog }: FfmpegOptions
): Promise<Blob> => {
    if (signal?.aborted) throw new FfmpegError('FFMPEG aborted');
    const [buffer, wasm] = await Promise.all([input.arrayBuffer(), resolveWasmURL()]);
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
        const job: FfmpegJob = { input: buffer, args, output, coreURL: absolute(coreURL), wasmURL: wasm };
        watch();
        worker.postMessage(job, [buffer]);
    });
};

export const probeFfmpeg = async (input: Blob, signal?: AbortSignal): Promise<string[]> => {
    const lines: string[] = [];
    const options: FfmpegOptions = {
        args: ['-t', '0.01'],
        output: { name: 'output.wav', mime: 'audio/wav' },
        onLog: (line) => lines.push(line),
        ...(signal ? { signal } : {}),
    };
    await runFfmpeg(input, options).catch((error: unknown) => {
        if (signal?.aborted) throw error;
    });
    return lines;
};
