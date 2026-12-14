import { NoSourceError } from '@/engine/api/errors';
import { i18n } from '@/i18n';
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
    if (isInterruptedDownload(error)) return i18n.t('engine.downloads.errors.stalled');
    if (error instanceof FfmpegError) return i18n.t('engine.downloads.errors.conversion', { message: error.message });
    const message = error instanceof Error ? error.message : String(error ?? '');
    if (/status 404/.test(message)) return i18n.t('engine.downloads.errors.notFound');
    if (/status 422/.test(message)) return i18n.t('engine.downloads.errors.forbidden');
    if (/(?:status|failed:) 429|Too Many Requests/i.test(message)) return i18n.t('engine.downloads.errors.rateLimited');
    if (UNAVAILABLE.test(message) || error instanceof NoSourceError) return i18n.t('engine.downloads.errors.noStream');
    return i18n.t('engine.downloads.errors.generic');
};
