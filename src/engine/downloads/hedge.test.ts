import { beforeEach, describe, expect, test } from 'vitest';
import { activeHedgeCount, HEDGE, hedgeFailure, readHedged } from './hedge';

interface Fake {
    size: number;
    chunk: number;
    everyMs: number;
    tag: number;
}

const streamResponse = ({ size, chunk, everyMs, tag }: Fake) => {
    let sent = 0;
    let timer: ReturnType<typeof setInterval> | undefined;
    const state = { cancelled: false };
    const body = new ReadableStream<Uint8Array>({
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
};

const read = (res: Response, options: Omit<Parameters<typeof readHedged>[2], 'totalBytes'> & { totalBytes: number }) =>
    readHedged(res, res.body as ReadableStream<Uint8Array<ArrayBuffer>>, options);

const firstByte = (chunks: Uint8Array[]) => chunks[0]?.[0];

describe('readHedged', () => {
    beforeEach(() => {
        Object.assign(HEDGE, { afterMs: 60, minEtaMs: 100, compareMs: 60, tickMs: 20, maxActive: 2, margin: 1.15 });
    });

    test('uses a faster alternate source only once it fully finishes first', async () => {
        const slow = streamResponse({ size: 4000, chunk: 10, everyMs: 10, tag: 1 });
        const fast = streamResponse({ size: 4000, chunk: 400, everyMs: 10, tag: 2 });
        let opened = 0;
        const seen: number[] = [];
        const won = await read(slow.res, {
            totalBytes: 4000,
            onProgress: (received) => seen.push(received),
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
        expect(activeHedgeCount()).toBe(0);
    });

    test('does not hedge a download that is already fast', async () => {
        const fast = streamResponse({ size: 4000, chunk: 1000, everyMs: 10, tag: 1 });
        let opened = 0;
        const won = await read(fast.res, {
            totalBytes: 4000,
            openAlternate: async () => {
                opened += 1;
                return null;
            },
        });
        expect(opened).toBe(0);
        expect(firstByte(won.chunks)).toBe(1);
    });

    test('keeps the original source when the alternate is no faster', async () => {
        const a = streamResponse({ size: 3000, chunk: 20, everyMs: 10, tag: 1 });
        const b = streamResponse({ size: 3000, chunk: 5, everyMs: 10, tag: 2 });
        const won = await read(a.res, { totalBytes: 3000, openAlternate: async () => b.res });
        expect(firstByte(won.chunks)).toBe(1);
        expect(b.state.cancelled).toBe(true);
        expect(activeHedgeCount()).toBe(0);
    });

    test('falls back to the alternate when the original fails', async () => {
        const broken = new Response(
            new ReadableStream<Uint8Array>({
                start(controller) {
                    controller.enqueue(new Uint8Array(10));
                    setTimeout(() => controller.error(new Error('reset')), 120);
                },
            }),
            { headers: { 'Content-Length': '3000' } }
        );
        const good = streamResponse({ size: 3000, chunk: 30, everyMs: 10, tag: 2 });
        const won = await read(broken, { totalBytes: 3000, openAlternate: async () => good.res });
        expect(firstByte(won.chunks)).toBe(2);
    });

    test('never aborts a working original when a faster alternate later stalls', async () => {
        const steady = streamResponse({ size: 3000, chunk: 15, everyMs: 10, tag: 1 });
        const flaky = new Response(
            new ReadableStream<Uint8Array>({
                start(controller) {
                    let sent = 0;
                    const timer = setInterval(() => {
                        controller.enqueue(new Uint8Array(300).fill(2));
                        sent += 1;
                        if (sent === 5) {
                            clearInterval(timer);
                            setTimeout(() => controller.error(new Error('stalled')), 200);
                        }
                    }, 10);
                },
            }),
            { headers: { 'Content-Length': '3000' } }
        );
        const won = await read(steady.res, { totalBytes: 3000, openAlternate: async () => flaky });
        expect(firstByte(won.chunks)).toBe(1);
        expect(won.chunks.reduce((n, c) => n + c.byteLength, 0)).toBe(3000);
        expect(steady.state.cancelled).toBe(false);
        expect(activeHedgeCount()).toBe(0);
    });

    test('blames the original source when both fail', async () => {
        const failing = (ms: number) =>
            new Response(
                new ReadableStream<Uint8Array>({
                    start(controller) {
                        controller.enqueue(new Uint8Array(10));
                        setTimeout(() => controller.error(new Error(`reset ${ms}`)), ms);
                    },
                }),
                { headers: { 'Content-Length': '3000', 'X-Source': 'fallback2' } }
            );
        const error = await read(failing(150), { totalBytes: 3000, openAlternate: async () => failing(30) }).catch(
            (caught: unknown) => caught
        );
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBe('reset 150');
        expect(hedgeFailure(error)).toEqual({ lane: 'primary', alternateSource: 'fallback2' });
        expect(activeHedgeCount()).toBe(0);
    });
});
