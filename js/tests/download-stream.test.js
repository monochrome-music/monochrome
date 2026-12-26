import { describe, expect, it } from 'vitest';
import { readBodyWithWatchdog } from '../download-stream.js';

const bytes = (n) => new Uint8Array(n);

function body(parts, { stall = false } = {}) {
    return new ReadableStream({
        async pull(controller) {
            if (parts.length) return controller.enqueue(parts.shift());
            if (stall) return new Promise(() => {});
            controller.close();
        },
    });
}

describe('readBodyWithWatchdog', () => {
    it('returns all chunks for a complete body', async () => {
        const chunks = await readBodyWithWatchdog(body([bytes(3), bytes(4)]), { totalBytes: 7 });
        expect(chunks.reduce((n, c) => n + c.byteLength, 0)).toBe(7);
    });

    it('rejects when the stream stops sending data', async () => {
        await expect(
            readBodyWithWatchdog(body([bytes(3)], { stall: true }), { totalBytes: 10, stallMs: 50 })
        ).rejects.toMatchObject({ code: 'DOWNLOAD_STALLED' });
    });

    it('rejects a body shorter than Content-Length', async () => {
        await expect(readBodyWithWatchdog(body([bytes(3)]), { totalBytes: 10 })).rejects.toMatchObject({
            code: 'DOWNLOAD_TRUNCATED',
        });
    });

    it('rejects with AbortError when cancelled', async () => {
        const ctl = new AbortController();
        const p = readBodyWithWatchdog(body([bytes(1)], { stall: true }), { signal: ctl.signal, stallMs: 5000 });
        setTimeout(() => ctl.abort(), 20);
        await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    });
});
