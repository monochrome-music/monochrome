import { describe, expect, test } from 'vitest';
import { clampWindow, growDown, growUp, initialWindow, rowPitch, windowAround } from './queueWindow';

describe('queue window', () => {
    test('renders everything for short queues', () => {
        expect(initialWindow(1200, 900)).toEqual({ start: 0, end: 1200 });
    });

    test('centres long queues on the current track in hundreds', () => {
        expect(initialWindow(5000, 2345)).toEqual({ start: 1800, end: 2800 });
        expect(initialWindow(5000, 100)).toEqual({ start: 0, end: 1000 });
    });

    test('slides down by a chunk and keeps the cap', () => {
        expect(growDown({ start: 1800, end: 2800 }, 5000)).toEqual({ start: 2000, end: 3000 });
        expect(growDown({ start: 4000, end: 4900 }, 5000)).toEqual({ start: 4000, end: 5000 });
        expect(growDown({ start: 4000, end: 5000 }, 5000)).toEqual({ start: 4000, end: 5000 });
    });

    test('slides up by a chunk and keeps the cap', () => {
        expect(growUp({ start: 1800, end: 2800 })).toEqual({ start: 1600, end: 2600 });
        expect(growUp({ start: 100, end: 1100 })).toEqual({ start: 0, end: 900 });
        expect(growUp({ start: 0, end: 1000 })).toEqual({ start: 0, end: 1000 });
    });

    test('clamps after the queue shrinks', () => {
        expect(clampWindow({ start: 1800, end: 2800 }, 2000)).toEqual({ start: 1800, end: 2000 });
        expect(clampWindow({ start: 1800, end: 2800 }, 1000)).toEqual({ start: 0, end: 1000 });
    });

    test('measures the row pitch from rendered rows including gaps', () => {
        expect(rowPitch(100, 100 + 999 * 60, 1000, 56)).toBe(60);
        expect(rowPitch(0, 0, 1, 56)).toBe(56);
        expect(rowPitch(0, 0, 0, 0)).toBe(0);
    });

    test('recentres only when the target row is outside the window', () => {
        const window = { start: 1800, end: 2800 };
        expect(windowAround(window, 5000, 2000)).toBe(window);
        expect(windowAround(window, 5000, 400)).toEqual({ start: 0, end: 1000 });
        expect(windowAround(window, 5000, 9000)).toEqual({ start: 4400, end: 5000 });
    });
});
