import { describe, it, expect, beforeEach } from 'vitest';
import { readHedged, HEDGE, _activeHedges } from './download-hedge.js';

function streamResponse({ size, chunk, everyMs, tag }) {
    let sent = 0;
    let timer = null;
    const state = { cancelled: false };
    const body = new ReadableStream({
        start(controller) {
            timer = setInterval(() => {
                const n = Math.min(chunk, size - sent);
                controller.enqueue(new Uint8Array(n).fill(tag));
                sent += n;
                if (sent >= size) {
                    clearInterval(timer);
                    controller.close();
                }
            }, everyMs);
        },
        cancel() {
            state.cancelled = true;
            clearInterval(timer);
        },
    });
    const res = new Response(body, { headers: { 'Content-Length': String(size), 'Content-Type': 'audio/flac' } });
    return { res, state };
}

const firstByte = (chunks) => chunks[0][0];

describe('readHedged', () => {
    beforeEach(() => {
        Object.assign(HEDGE, { afterMs: 60, minEtaMs: 100, compareMs: 60, tickMs: 20, maxActive: 2, margin: 1.15 });
    });

    it('switches to a faster alternate source when the first one is slow', async () => {
        const slow = streamResponse({ size: 4000, chunk: 10, everyMs: 10, tag: 1 });
        const fast = streamResponse({ size: 4000, chunk: 400, everyMs: 10, tag: 2 });
        let opened = 0;
        const seen = [];
        const won = await readHedged(slow.res, {
            totalBytes: 4000,
            onProgress: (p) => seen.push(p.receivedBytes),
            openAlternate: async () => {
                opened += 1;
                return fast.res;
            },
        });
        expect(opened).toBe(1);
        expect(firstByte(won.chunks)).toBe(2);
        expect(won.chunks.reduce((n, c) => n + c.byteLength, 0)).toBe(4000);
        expect(slow.state.cancelled).toBe(true);
        expect(seen.at(-1)).toBe(4000);
        expect(_activeHedges()).toBe(0);
    });

    it('does not hedge a download that is already fast', async () => {
        const fast = streamResponse({ size: 4000, chunk: 1000, everyMs: 10, tag: 1 });
        let opened = 0;
        const won = await readHedged(fast.res, {
            totalBytes: 4000,
            openAlternate: async () => {
                opened += 1;
                return null;
            },
        });
        expect(opened).toBe(0);
        expect(firstByte(won.chunks)).toBe(1);
    });

    it('keeps the original source when the alternate is no faster', async () => {
        const a = streamResponse({ size: 3000, chunk: 20, everyMs: 10, tag: 1 });
        const b = streamResponse({ size: 3000, chunk: 5, everyMs: 10, tag: 2 });
        const won = await readHedged(a.res, { totalBytes: 3000, openAlternate: async () => b.res });
        expect(firstByte(won.chunks)).toBe(1);
        expect(b.state.cancelled).toBe(true);
        expect(_activeHedges()).toBe(0);
    });

    it('falls back to the alternate when the original fails', async () => {
        const broken = new Response(
            new ReadableStream({
                start(c) {
                    c.enqueue(new Uint8Array(10));
                    setTimeout(() => c.error(new Error('reset')), 120);
                },
            }),
            { headers: { 'Content-Length': '3000' } }
        );
        const good = streamResponse({ size: 3000, chunk: 30, everyMs: 10, tag: 2 });
        const won = await readHedged(broken, { totalBytes: 3000, openAlternate: async () => good.res });
        expect(firstByte(won.chunks)).toBe(2);
    });
});
