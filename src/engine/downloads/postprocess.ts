import { getSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import { isAbortError } from '@/lib/async';
import { FfmpegError } from './errors';
import { probeFfmpeg, runFfmpeg, type FfmpegProgress } from './ffmpeg';
import { rebuildFlacWithoutMetadata } from './flac';
import {
    CUSTOM_FORMATS,
    LOSSY_BITRATES,
    containerFormat,
    isCustomFormat,
    type DownloadQuality,
    type EncodeFormat,
} from './formats';
import { extensionFromBlob } from './media';

interface PostProcessOptions {
    quality: DownloadQuality;
    sourceQuality: string | null;
    signal?: AbortSignal;
    onProgress?: (progress: FfmpegProgress) => void;
}

const FLAC_STREAM = /Stream #\d:\d -> #\d:\d \(flac/;

const encode = (blob: Blob, format: EncodeFormat, options: PostProcessOptions) =>
    runFfmpeg(blob, {
        args: format.ffmpegArgs,
        output: { name: format.outputFilename, mime: format.outputMime },
        ...(options.signal ? { signal: options.signal } : {}),
        ...(options.onProgress ? { onProgress: options.onProgress } : {}),
    });

const cancelled = (error: unknown, signal?: AbortSignal) =>
    signal?.aborted || isAbortError(error) || (error instanceof FfmpegError && error.message === 'FFMPEG aborted');

const isLosslessSource = async (blob: Blob, extension: string, options: PostProcessOptions, stated: boolean) => {
    const declared = options.sourceQuality === 'LOSSLESS' || options.sourceQuality === 'HI_RES_LOSSLESS';
    if (extension === 'flac' || (extension === 'm4a' && declared)) return true;
    if (!stated) return false;
    const log = await probeFfmpeg(blob, options.signal);
    return log.some((line) => FLAC_STREAM.test(line));
};

const toLossy = async (blob: Blob, options: PostProcessOptions): Promise<Blob> => {
    const bitrate = options.quality === 'HIGH' || options.quality === 'LOW' ? LOSSY_BITRATES[options.quality] : '256k';
    try {
        return await encode(
            blob,
            {
                displayName: 'AAC',
                ffmpegArgs: ['-map_metadata', '-1', '-c:a', 'aac', '-b:a', bitrate],
                outputFilename: 'output.m4a',
                outputMime: 'audio/mp4',
                extension: 'm4a',
            },
            options
        );
    } catch (error) {
        if (cancelled(error, options.signal)) throw error;
        return blob;
    }
};

const toLosslessContainer = async (blob: Blob, extension: string, options: PostProcessOptions): Promise<Blob> => {
    const container = containerFormat(getSetting(SETTINGS.losslessContainer));
    try {
        if (container.alwaysTranscode || extension !== 'flac') return await encode(blob, container, options);
        return await rebuildFlacWithoutMetadata(blob);
    } catch (error) {
        if (cancelled(error, options.signal)) throw error;
        return blob;
    }
};

const postProcess = async (blob: Blob, options: PostProcessOptions): Promise<Blob> => {
    const extension = await extensionFromBlob(blob);
    const stated = (options.sourceQuality || options.quality).endsWith('LOSSLESS');
    const lossless = await isLosslessSource(blob, extension, options, stated);
    if (isCustomFormat(options.quality)) {
        if (!lossless) return blob;
        try {
            return await encode(blob, CUSTOM_FORMATS[options.quality], options);
        } catch (error) {
            if (cancelled(error, options.signal)) throw error;
            return blob;
        }
    }
    if (lossless && !stated) return toLossy(blob, options);
    if (!stated || !lossless) return blob;
    return toLosslessContainer(blob, extension, options);
};

const STALL_MS = 120_000;

export const applyAudioPostProcessing = (blob: Blob, options: PostProcessOptions): Promise<Blob> => {
    const { signal, onProgress } = options;
    const controller = new AbortController();
    const onAbort = () => controller.abort(signal?.reason);
    signal?.addEventListener('abort', onAbort, { once: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    return new Promise<Blob>((resolve, reject) => {
        const arm = () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                controller.abort();
                resolve(blob);
            }, STALL_MS);
        };
        arm();
        postProcess(blob, {
            ...options,
            signal: controller.signal,
            onProgress: (progress) => {
                arm();
                onProgress?.(progress);
            },
        }).then(resolve, (error: unknown) => (signal?.aborted ? reject(error) : resolve(blob)));
    }).finally(() => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
    });
};
