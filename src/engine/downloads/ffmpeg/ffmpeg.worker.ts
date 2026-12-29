import type { FfmpegJob, FfmpegMessage } from './protocol';

interface FfmpegCore {
    FS: {
        writeFile(path: string, data: Uint8Array): void;
        readFile(path: string): Uint8Array<ArrayBuffer>;
    };
    ret: number;
    setLogger(logger: (log: { message: string }) => void): void;
    setProgress(handler: (event: { progress: number }) => void): void;
    exec(...args: string[]): void;
}

type CreateCore = (options: { mainScriptUrlOrBlob: string }) => Promise<FfmpegCore>;

const post = (message: FfmpegMessage) => self.postMessage(message);

const seconds = (stamp: string | undefined): number | null => {
    const match = stamp?.match(/(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (!match) return null;
    return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
};

let duration: number | null = null;
let lastPercent = 0;

const onLog = ({ message }: { message: string }) => {
    post({ type: 'log', message });
    if (duration === null) {
        duration = seconds(message.match(/Duration: (\S+),/)?.[1]);
        if (duration) post({ type: 'progress', stage: 'parsing', percent: null });
        return;
    }
    const time = seconds(message.match(/time=(\S+)/)?.[1]);
    if (time === null || !duration) return;
    const percent = Math.min(100, (time / duration) * 100);
    if (percent - lastPercent < 0.1 && percent !== 100) return;
    lastPercent = percent;
    post({ type: 'progress', stage: 'encoding', percent });
};

const onProgress = ({ progress }: { progress: number }) => {
    if (!duration) post({ type: 'progress', stage: 'encoding', percent: Math.max(0, Math.min(100, progress * 100)) });
};

const run = async ({ input, args, output, coreURL, wasmURL }: FfmpegJob): Promise<Blob> => {
    post({ type: 'progress', stage: 'loading', percent: null });
    const { default: createCore } = (await import(/* @vite-ignore */ coreURL)) as { default: CreateCore };
    const core = await createCore({
        mainScriptUrlOrBlob: `${coreURL}#${btoa(JSON.stringify({ wasmURL, workerURL: '' }))}`,
    });
    core.setLogger(onLog);
    core.setProgress(onProgress);
    post({ type: 'progress', stage: 'encoding', percent: 0 });
    core.FS.writeFile('input', new Uint8Array(input));
    core.exec('-i', 'input', ...args, output.name);
    if (core.ret !== 0) throw new Error(`FFmpeg failed with exit code ${core.ret}`);
    post({ type: 'progress', stage: 'finalizing', percent: 100 });
    return new Blob([core.FS.readFile(output.name)], { type: output.mime });
};

self.onmessage = async (event: MessageEvent<FfmpegJob>) => {
    try {
        post({ type: 'complete', blob: await run(event.data) });
    } catch (error) {
        post({ type: 'error', message: error instanceof Error ? error.message : String(error) });
    }
};
