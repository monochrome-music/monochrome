import { describe, expect, test } from 'vitest';
import { RequestDeduper } from './cache';

describe('RequestDeduper', () => {
    test('shares a pending request between callers', async () => {
        const deduper = new RequestDeduper();
        let calls = 0;
        const request = () => Promise.resolve(++calls);
        const [a, b] = await Promise.all([deduper.run('k', request), deduper.run('k', request)]);
        expect([a, b, calls]).toEqual([1, 1, 1]);
    });

    test('keeps serving other callers when one caller aborts', async () => {
        const deduper = new RequestDeduper();
        const first = new AbortController();
        let shared: AbortSignal | undefined;
        let finish: (value: string) => void = () => undefined;
        const request = (signal: AbortSignal) => {
            shared = signal;
            return new Promise<string>((resolve) => {
                finish = resolve;
            });
        };
        const aborted = deduper.run('k', request, first.signal);
        const waiting = deduper.run('k', request, new AbortController().signal);
        first.abort();
        await expect(aborted).rejects.toThrow();
        expect(shared?.aborted).toBe(false);
        finish('done');
        await expect(waiting).resolves.toBe('done');
    });

    test('aborts the shared request once every caller has aborted', async () => {
        const deduper = new RequestDeduper();
        const a = new AbortController();
        const b = new AbortController();
        let shared: AbortSignal | undefined;
        const request = (signal: AbortSignal) => {
            shared = signal;
            return new Promise<string>(() => undefined);
        };
        const first = deduper.run('k', request, a.signal);
        const second = deduper.run('k', request, b.signal);
        a.abort();
        b.abort();
        await Promise.allSettled([first, second]);
        expect(shared?.aborted).toBe(true);
        await expect(deduper.run('k', () => Promise.resolve('fresh'))).resolves.toBe('fresh');
    });
});
