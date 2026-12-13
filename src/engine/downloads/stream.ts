import { DownloadStallError, DownloadTruncatedError, abortError } from './errors';

const STALL_TIMEOUT_MS = 45_000;

export type BytesListener = (receivedBytes: number, totalBytes: number | null) => void;

interface ReadOptions {
    signal?: AbortSignal | undefined;
    totalBytes: number | null;
    onProgress?: BytesListener | undefined;
    stallMs?: number;
}

export const contentLength = (response: Response): number | null => {
    const value = parseInt(response.headers.get('Content-Length') ?? '', 10);
    return Number.isFinite(value) && value > 0 ? value : null;
};

export const readBodyWithWatchdog = async (
    body: ReadableStream<Uint8Array<ArrayBuffer>>,
    { signal, totalBytes, onProgress, stallMs = STALL_TIMEOUT_MS }: ReadOptions
): Promise<Uint8Array<ArrayBuffer>[]> => {
    const reader = body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let received = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let fail: (error: unknown) => void = () => undefined;
    const interrupted = new Promise<never>((_, reject) => (fail = reject));
    const arm = () => {
        clearTimeout(timer);
        timer = setTimeout(() => fail(new DownloadStallError(stallMs)), stallMs);
    };
    const onAbort = () => fail(signal?.reason ?? abortError());
    if (signal?.aborted) onAbort();
    else signal?.addEventListener('abort', onAbort, { once: true });
    try {
        arm();
        for (;;) {
            const { done, value } = await Promise.race([reader.read(), interrupted]);
            if (done) break;
            chunks.push(value);
            received += value.byteLength;
            arm();
            onProgress?.(received, totalBytes);
        }
    } catch (error) {
        reader.cancel().catch(() => undefined);
        throw error;
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
    }
    if (totalBytes && received < totalBytes) throw new DownloadTruncatedError(received, totalBytes);
    return chunks;
};
