import { DownloadProgress } from './progressEvents.js';

const DOWNLOAD_STALL_MS = 45000;

/** Reads a stream response body with an inactivity stall watchdog and truncation verification. */
export async function readBodyWithWatchdog(body, { signal, totalBytes, onProgress, stallMs = DOWNLOAD_STALL_MS }) {
    const reader = body.getReader();
    const chunks = [];
    let received = 0;
    let timer = null;
    let rejectStall = null;
    const stalled = new Promise((_, reject) => (rejectStall = reject));
    const arm = () => {
        clearTimeout(timer);
        timer = setTimeout(
            () => rejectStall(Object.assign(new Error('Download stalled'), { code: 'DOWNLOAD_STALLED' })),
            stallMs
        );
    };
    const onAbort = () => rejectStall(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
        arm();
        for (;;) {
            const { done, value } = await Promise.race([reader.read(), stalled]);
            if (done) break;
            chunks.push(value);
            received += value.byteLength;
            arm();
            onProgress?.(new DownloadProgress(received, totalBytes || undefined));
        }
    } catch (err) {
        reader.cancel().catch(() => {});
        throw err;
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
    }
    if (totalBytes && received < totalBytes) {
        throw Object.assign(new Error(`Download truncated (${received}/${totalBytes} bytes)`), {
            code: 'DOWNLOAD_TRUNCATED',
        });
    }
    return chunks;
}
