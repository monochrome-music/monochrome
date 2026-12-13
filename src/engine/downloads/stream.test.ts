import { describe, expect, test } from 'vitest';
import { readBodyWithWatchdog } from './stream';

const bytes = (n: number) => new Uint8Array(n);

const body = (parts: Uint8Array<ArrayBuffer>[], stall = false) =>
    new ReadableStream<Uint8Array<ArrayBuffer>>({
        pull(controller) {
            const next = parts.shift();
            if (next) return controller.enqueue(next);
            if (stall) return new Promise<void>(() => undefined);
            controller.close();
        },
    });

describe('readBodyWithWatchdog', () => {
    test('returns all chunks for a complete body and reports progress', async () => {
        const seen: [number, number | null][] = [];
        const chunks = await readBodyWithWatchdog(body([bytes(3), bytes(4)]), {
            totalBytes: 7,
            onProgress: (received, total) => seen.push([received, total]),
        });
        expect(chunks.reduce((n, c) => n + c.byteLength, 0)).toBe(7);
        expect(seen).toEqual([
            [3, 7],
            [7, 7],
        ]);
    });

    test('rejects when the stream stops sending data', async () => {
        await expect(
            readBodyWithWatchdog(body([bytes(3)], true), { totalBytes: 10, stallMs: 50 })
        ).rejects.toMatchObject({ code: 'DOWNLOAD_STALLED' });
    });

    test('rejects a body shorter than Content-Length', async () => {
        await expect(readBodyWithWatchdog(body([bytes(3)]), { totalBytes: 10 })).rejects.toMatchObject({
            code: 'DOWNLOAD_TRUNCATED',
        });
    });

    test('rejects with AbortError when cancelled', async () => {
        const ctl = new AbortController();
        const reading = readBodyWithWatchdog(body([bytes(1)], true), {
            signal: ctl.signal,
            totalBytes: null,
            stallMs: 5000,
        });
        setTimeout(() => ctl.abort(), 20);
        await expect(reading).rejects.toMatchObject({ name: 'AbortError' });
    });
});
