import type { Quality } from '@/engine/types';

export interface EncodeFormat {
    displayName: string;
    ffmpegArgs: readonly string[];
    outputFilename: string;
    outputMime: string;
    extension: string;
}

interface CustomFormat extends EncodeFormat {
    category: 'MP3' | 'OGG' | 'Opus' | 'AAC';
}

interface ContainerFormat extends EncodeFormat {
    alwaysTranscode: boolean;
}

const STRIP = ['-map_metadata', '-1'];

const mp3 = (kbps: number): CustomFormat => ({
    displayName: `MP3 ${kbps}kbps`,
    ffmpegArgs: [...STRIP, '-c:a', 'libmp3lame', '-b:a', `${kbps}k`, '-ar', '44100'],
    outputFilename: 'output.mp3',
    outputMime: 'audio/mpeg',
    extension: 'mp3',
    category: 'MP3',
});

const ogg = (kbps: number): CustomFormat => ({
    displayName: `OGG ${kbps}kbps`,
    ffmpegArgs: [...STRIP, '-c:a', 'libvorbis', '-b:a', `${kbps}k`, '-minrate', `${kbps}k`, '-maxrate', `${kbps}k`],
    outputFilename: 'output.ogg',
    outputMime: 'audio/ogg',
    extension: 'ogg',
    category: 'OGG',
});

const opus = (kbps: number): CustomFormat => ({
    displayName: `Opus ${kbps}kbps`,
    ffmpegArgs: [...STRIP, '-c:a', 'libopus', '-b:a', `${kbps}k`],
    outputFilename: 'output.opus',
    outputMime: 'audio/opus',
    extension: 'opus',
    category: 'Opus',
});

export const CUSTOM_FORMATS = {
    FFMPEG_MP3_320: mp3(320),
    FFMPEG_MP3_256: mp3(256),
    FFMPEG_MP3_128: mp3(128),
    FFMPEG_OGG_320: ogg(320),
    FFMPEG_OGG_256: ogg(256),
    FFMPEG_OGG_128: ogg(128),
    FFMPEG_OPUS_320: opus(320),
    FFMPEG_OPUS_256: opus(256),
    FFMPEG_OPUS_192: opus(192),
    FFMPEG_OPUS_160: opus(160),
    FFMPEG_OPUS_128: opus(128),
    FFMPEG_OPUS_96: opus(96),
    FFMPEG_AAC_256: {
        displayName: 'AAC 256kbps',
        ffmpegArgs: [...STRIP, '-c:a', 'aac', '-b:a', '256k'],
        outputFilename: 'output.m4a',
        outputMime: 'audio/mp4',
        extension: 'm4a',
        category: 'AAC',
    },
} satisfies Record<string, CustomFormat>;

type CustomFormatId = keyof typeof CUSTOM_FORMATS;
export type DownloadQuality = Quality | CustomFormatId;

const CONTAINER_FORMATS = {
    flac: {
        displayName: 'FLAC',
        ffmpegArgs: ['-vn', ...STRIP, '-map', '0:a', '-c:a', 'copy'],
        outputFilename: 'output.flac',
        outputMime: 'audio/flac',
        extension: 'flac',
        alwaysTranscode: false,
    },
    alac: {
        displayName: 'Apple Lossless',
        ffmpegArgs: ['-c:a', 'alac'],
        outputFilename: 'output.m4a',
        outputMime: 'audio/mp4',
        extension: 'm4a',
        alwaysTranscode: true,
    },
} satisfies Record<string, ContainerFormat>;

type ContainerFormatId = keyof typeof CONTAINER_FORMATS;

export const isCustomFormat = (quality: string): quality is CustomFormatId => Object.hasOwn(CUSTOM_FORMATS, quality);

export const containerFormat = (id: string): ContainerFormat =>
    CONTAINER_FORMATS[Object.hasOwn(CONTAINER_FORMATS, id) ? (id as ContainerFormatId) : 'flac'];

export const toDownloadQuality = (value: string): DownloadQuality => {
    if (isCustomFormat(value)) return value;
    return value === 'HIGH' || value === 'LOW' ? value : 'LOSSLESS';
};

export const streamQuality = (quality: DownloadQuality): Quality => (isCustomFormat(quality) ? 'LOSSLESS' : quality);

export const LOSSY_BITRATES: Readonly<Record<'HIGH' | 'LOW', string>> = { HIGH: '320k', LOW: '96k' };
