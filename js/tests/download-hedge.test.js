import { describe, it, expect, beforeEach } from 'vitest';
import { readHedged, HEDGE, _activeHedges } from '../download-hedge.js';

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

    it('uses a faster alternate source only once it fully finishes first', async () => {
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

    it('never aborts a working original when a faster alternate later stalls', async () => {
        const steady = streamResponse({ size: 3000, chunk: 15, everyMs: 10, tag: 1 });
        const flaky = new Response(
            new ReadableStream({
                start(c) {
                    let n = 0;
                    const timer = setInterval(() => {
                        c.enqueue(new Uint8Array(300).fill(2));
                        n += 1;
                        if (n === 5) {
                            clearInterval(timer);
                            setTimeout(() => c.error(new Error('stalled')), 200);
                        }
                    }, 10);
                },
            }),
            { headers: { 'Content-Length': '3000' } }
        );
        const won = await readHedged(steady.res, { totalBytes: 3000, openAlternate: async () => flaky });
        expect(firstByte(won.chunks)).toBe(1);
        expect(won.chunks.reduce((n, c) => n + c.byteLength, 0)).toBe(3000);
        expect(steady.state.cancelled).toBe(false);
        expect(_activeHedges()).toBe(0);
    });

    it('marks the original as the failed source when both fail', async () => {
        const failing = (ms) =>
            new Response(
                new ReadableStream({
                    start(c) {
                        c.enqueue(new Uint8Array(10));
                        setTimeout(() => c.error(new Error(`reset ${ms}`)), ms);
                    },
                }),
                { headers: { 'Content-Length': '3000', 'X-Source': 'alt-src' } }
            );
        const err = await readHedged(failing(150), {
            totalBytes: 3000,
            openAlternate: async () => failing(30),
        }).catch((e) => e);
        expect(err.message).toBe('reset 150');
        expect(err.failedLane).toBe('primary');
        expect(err.alternateSource).toBe('alt-src');
        expect(_activeHedges()).toBe(0);
    });
});
