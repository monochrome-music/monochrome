import { describe, expect, test } from 'vitest';
import { adjustCorrection, clampSeekTime } from './seek-correction';

describe('clampSeekTime', () => {
    test('clamps to the track bounds', () => {
        expect(clampSeekTime(-3, 100)).toBe(0);
        expect(clampSeekTime(120, 100)).toBe(100);
        expect(clampSeekTime(50, Number.NaN)).toBe(50);
        expect(clampSeekTime(Number.NaN, 100)).toBe(0);
    });
});

describe('adjustCorrection', () => {
    test('stops once the landing is within tolerance', () => {
        expect(adjustCorrection(0, 30, 29.97)).toBeNull();
    });

    test('accumulates the miss', () => {
        expect(adjustCorrection(0.5, 30, 29.5)).toBeCloseTo(1);
        expect(adjustCorrection(-0.2, 30, 30.3)).toBeCloseTo(-0.5);
    });

    test('caps the correction at two seconds', () => {
        expect(adjustCorrection(1.5, 30, 28)).toBe(2);
        expect(adjustCorrection(-1.5, 30, 33)).toBe(-2);
    });
});
