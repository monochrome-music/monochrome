import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { holdBusy, isBusy, subscribeBusy, whenIdle } from './busy';

describe('busy', () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    test('waits for every hold to be released', () => {
        const run = vi.fn();
        const first = holdBusy();
        const second = holdBusy();
        whenIdle(run, isBusy, 100);
        first();
        first();
        vi.advanceTimersByTime(500);
        expect(run).not.toHaveBeenCalled();
        second();
        vi.advanceTimersByTime(100);
        expect(run).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(500);
        expect(run).toHaveBeenCalledTimes(1);
    });

    test('runs straight away when nothing is held', () => {
        const run = vi.fn();
        whenIdle(run);
        expect(run).toHaveBeenCalledTimes(1);
    });

    test('tells listeners only when busy starts and ends', () => {
        const seen: boolean[] = [];
        const off = subscribeBusy((busy) => seen.push(busy));
        const first = holdBusy();
        const second = holdBusy();
        first();
        second();
        second();
        off();
        holdBusy()();
        expect(seen).toEqual([true, false]);
    });
});
