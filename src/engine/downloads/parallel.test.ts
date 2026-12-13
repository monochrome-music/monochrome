import { describe, expect, test } from 'vitest';
import { BulkMeter } from './meter';
import { settleInOrder, settleWithRetry } from './parallel';

const fakeWorker = (delays: number[], fail: number[] = []) => {
    const state = { active: 0, peak: 0 };
    const worker = async (id: number) => {
        state.active += 1;
        state.peak = Math.max(state.peak, state.active);
        await new Promise((resolve) => setTimeout(resolve, delays[id]));
        state.active -= 1;
        if (fail.includes(id)) throw new Error(`boom ${id}`);
        return id;
    };
    return { state, worker };
};

describe('settleInOrder', () => {
    test('runs six at a time but yields in item order', async () => {
        const delays = [60, 10, 30, 5, 20, 15, 25, 8, 40];
        const { state, worker } = fakeWorker(delays);
        const seen: [number, boolean][] = [];
        const ids = delays.map((_, id) => id);
        for await (const result of settleInOrder(ids, worker, { signal: new AbortController().signal })) {
            seen.push([result.index, result.ok]);
        }
        expect(seen).toEqual(delays.map((_, index) => [index, true]));
        expect(state.peak).toBe(6);
    });

    test('reports failed items without stopping the rest', async () => {
        const { worker } = fakeWorker([5, 5, 5], [1]);
        const results: boolean[] = [];
        for await (const result of settleInOrder([0, 1, 2], worker, { signal: new AbortController().signal })) {
            results.push(result.ok);
        }
        expect(results).toEqual([true, false, true]);
    });

    test('rethrows an abort instead of yielding it', async () => {
        const controller = new AbortController();
        const worker = () =>
            new Promise<number>((_, reject) =>
                controller.signal.addEventListener('abort', () => reject(new DOMException('x', 'AbortError')))
            );
        const run = async () => {
            for await (const result of settleInOrder([0, 1], worker, { signal: controller.signal })) void result;
        };
        const running = run();
        controller.abort();
        await expect(running).rejects.toMatchObject({ name: 'AbortError' });
    });
});

describe('settleWithRetry', () => {
    test('retries failed items once and keeps their original index', async () => {
        const calls = new Map<number, number>();
        const worker = async (id: number) => {
            calls.set(id, (calls.get(id) ?? 0) + 1);
            await new Promise((resolve) => setTimeout(resolve, 5));
            if (id === 3 || (id === 1 && calls.get(id) === 1)) throw new Error(`boom ${id}`);
            return id;
        };
        const seen: [number, boolean, number][] = [];
        for await (const result of settleWithRetry([0, 1, 2, 3], worker, { signal: new AbortController().signal })) {
            seen.push([result.index, result.ok, result.item]);
        }
        expect(seen).toEqual([
            [0, true, 0],
            [2, true, 2],
            [1, true, 1],
            [3, false, 3],
        ]);
        expect([...calls.entries()].sort()).toEqual([
            [0, 1],
            [1, 2],
            [2, 1],
            [3, 2],
        ]);
    });
});

describe('BulkMeter', () => {
    test('sums finished and partial tracks and drops finished rows', () => {
        const meter = new BulkMeter(() => undefined);
        const a = meter.start('a');
        const b = meter.start('b');
        meter.update(a, { phase: 'downloading', receivedBytes: 50, totalBytes: 100 });
        meter.update(b, { phase: 'downloading', receivedBytes: 100, totalBytes: 100 });
        expect(meter.snapshot().done).toBeCloseTo(1.49);
        meter.finish(b);
        const snapshot = meter.snapshot();
        expect(snapshot.done).toBeCloseTo(1.5);
        expect(snapshot.tracks.map((track) => track.title)).toEqual(['a']);
    });
});
