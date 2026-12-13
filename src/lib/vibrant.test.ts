import { describe, expect, test } from 'vitest';
import { accentFor, vibrantColor } from './vibrant';

const pixels = (...colors: [number, number, number, number][]) => colors.flat();

describe('vibrantColor', () => {
    test('prefers the most saturated mid-lightness pixel', () => {
        expect(vibrantColor(pixels([128, 128, 128, 255], [200, 60, 60, 255], [230, 20, 20, 255]))).toEqual([
            230, 20, 20,
        ]);
    });

    test('falls back to non-extreme pixels and skips transparent ones', () => {
        expect(vibrantColor(pixels([255, 0, 0, 0], [90, 90, 90, 255]))).toEqual([90, 90, 90]);
        expect(vibrantColor(pixels([0, 0, 0, 255], [255, 255, 255, 255]))).toBeNull();
    });
});

const luma = ([r, g, b]: readonly number[]) => ((r ?? 0) * 299 + (g ?? 0) * 587 + (b ?? 0) * 114) / 1000;

describe('accentFor', () => {
    test('lightens dark colors on dark themes and picks a readable foreground', () => {
        const { accent, onAccent } = accentFor([20, 10, 60], false);
        expect(luma(accent)).toBeGreaterThanOrEqual(80);
        expect(onAccent).toBe('#fff');
        expect(accentFor([250, 220, 120], false).onAccent).toBe('#000');
    });

    test('darkens bright colors on light themes', () => {
        const { accent, onAccent } = accentFor([250, 220, 120], true);
        expect(luma(accent)).toBeLessThanOrEqual(130);
        expect(onAccent).toBe('#fff');
    });
});
