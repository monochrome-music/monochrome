export class DownloadStallError extends Error {
    readonly code = 'DOWNLOAD_STALLED';
    readonly idleMs: number;

    constructor(idleMs: number) {
        super(`No data received for ${Math.round(idleMs / 1000)}s`);
        this.name = 'DownloadStallError';
        this.idleMs = idleMs;
    }
}

export class DownloadTruncatedError extends Error {
    readonly code = 'DOWNLOAD_TRUNCATED';

    constructor(received: number, total: number) {
        super(`Download truncated (${received}/${total} bytes)`);
        this.name = 'DownloadTruncatedError';
    }
}

export const isInterruptedDownload = (error: unknown): boolean =>
    error instanceof DownloadStallError || error instanceof DownloadTruncatedError;

export class FfmpegError extends Error {
    readonly code = 'FFMPEG_FAILED';

    constructor(message: string) {
        super(message);
        this.name = 'FfmpegError';
    }
}

export class TagLibError extends Error {
    readonly code = 'TAGLIB_FAILED';

    constructor(message: string) {
        super(message);
        this.name = 'TagLibError';
    }
}

export const abortError = (): DOMException => new DOMException('Download cancelled', 'AbortError');

const UNAVAILABLE = /Could not resolve audio stream|unavailable|NO_SOURCE/i;

export const describeDownloadError = (error: unknown): string => {
    if (isInterruptedDownload(error)) return 'Download stalled on every available source. Try again later.';
    if (error instanceof FfmpegError) return `Conversion failed: ${error.message}`;
    const message = error instanceof Error ? error.message : String(error ?? '');
    if (/status 404/.test(message)) return 'This track was not found on the provider';
    if (/status 422/.test(message)) return 'This track cannot be downloaded';
    if (/(?:status|failed:) 429|Too Many Requests/i.test(message))
        return 'Too Many Requests. Please wait a moment and try again.';
    if (UNAVAILABLE.test(message)) return 'No audio stream is available for this track';
    return 'Download failed. Please try again.';
};
