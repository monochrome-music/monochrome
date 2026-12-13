export interface FfmpegJob {
    input: ArrayBuffer;
    args: readonly string[];
    output: { name: string; mime: string };
    coreURL: string;
    wasmURL: string;
}

export type FfmpegStage = 'loading' | 'parsing' | 'encoding' | 'finalizing';

export type FfmpegMessage =
    | { type: 'log'; message: string }
    | { type: 'progress'; stage: FfmpegStage; percent: number | null }
    | { type: 'complete'; blob: Blob }
    | { type: 'error'; message: string };
