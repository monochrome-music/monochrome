import { getSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import { isAbortError } from '@/lib/async';
import { losslessKind, remuxFlacFromMp4, type LosslessKind } from './codec';
import { FfmpegError } from './errors';
import { runFfmpeg, type FfmpegProgress } from './ffmpeg';
import { rebuildFlacWithoutMetadata } from './flac';
import {
    CUSTOM_FORMATS,
    LOSSY_BITRATES,
    containerFormat,
    isCustomFormat,
    streamQuality,
    type DownloadQuality,
    type EncodeFormat,
} from './formats';

interface PostProcessOptions {
    quality: DownloadQuality;
    signal?: AbortSignal;
    onProgress?: (progress: FfmpegProgress) => void;
}

export interface ProcessedAudio {
    blob: Blob;
    lossy: boolean;
}

const CONTAINER_ATTEMPTS = 2;
const TO_FLAC = ['-vn', '-map_metadata', '-1', '-map', '0:a', '-c:a', 'flac'];

const encode = (blob: Blob, format: EncodeFormat, options: PostProcessOptions) =>
    runFfmpeg(blob, {
        args: format.ffmpegArgs,
        output: { name: format.outputFilename, mime: format.outputMime },
        ...(options.signal ? { signal: options.signal } : {}),
        ...(options.onProgress ? { onProgress: options.onProgress } : {}),
    });

const cancelled = (error: unknown, signal?: AbortSignal) =>
    signal?.aborted || isAbortError(error) || (error instanceof FfmpegError && error.message === 'FFMPEG aborted');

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

const encodeLossless = async (blob: Blob, kind: LosslessKind, options: PostProcessOptions): Promise<Blob> => {
    const container = containerFormat(getSetting(SETTINGS.losslessContainer));
    if (container.extension === 'm4a') return kind === 'alac' ? blob : encode(blob, container, options);
    if (kind === 'flac') return rebuildFlacWithoutMetadata(blob);
    if (kind === 'alac' || kind === 'pcm') return encode(blob, { ...container, ffmpegArgs: TO_FLAC }, options);
    const remuxed = kind === 'flac-mp4' ? await remuxFlacFromMp4(blob).catch(() => null) : null;
    return rebuildFlacWithoutMetadata(remuxed ?? (await encode(blob, container, options)));
};

const toLosslessContainer = async (blob: Blob, kind: LosslessKind, options: PostProcessOptions): Promise<Blob> => {
    for (let attempt = 0; attempt < CONTAINER_ATTEMPTS; attempt++) {
        try {
            return await encodeLossless(blob, kind, options);
        } catch (error) {
            if (cancelled(error, options.signal)) throw error;
        }
    }
    return blob;
};

const wantsLossless = (quality: DownloadQuality) => streamQuality(quality) === 'LOSSLESS';

const postProcess = async (blob: Blob, options: PostProcessOptions): Promise<ProcessedAudio> => {
    const kind = await losslessKind(blob);
    if (!kind) return { blob, lossy: wantsLossless(options.quality) };
    if (isCustomFormat(options.quality)) {
        return { blob: await encode(blob, CUSTOM_FORMATS[options.quality], options), lossy: false };
    }
    if (!wantsLossless(options.quality)) return { blob: await toLossy(blob, options), lossy: false };
    return { blob: await toLosslessContainer(blob, kind, options), lossy: false };
};

export const applyAudioPostProcessing = async (blob: Blob, options: PostProcessOptions): Promise<ProcessedAudio> => {
    try {
        return await postProcess(blob, options);
    } catch (error) {
        if (options.signal?.aborted || error instanceof FfmpegError) throw error;
        if (isCustomFormat(options.quality))
            throw new FfmpegError(error instanceof Error ? error.message : String(error));
        return { blob, lossy: false };
    }
};
