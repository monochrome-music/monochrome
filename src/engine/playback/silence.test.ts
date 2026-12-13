import { describe, expect, test } from 'vitest';
import { silenceBoundaries } from './silence';

const peaks = (values: number[]) => Float32Array.from(values);

describe('silenceBoundaries', () => {
    test('finds leading and trailing silence', () => {
        const result = silenceBoundaries(peaks([0, 0, 0.5, 1, 0.4, 0, 0, 0, 0, 0]), 10);
        expect(result.leading).toBe(2);
        expect(result.trailingStart).toBe(5);
        expect(result.hasTrailing).toBe(true);
    });

    test('ignores trailing silence of half a second or less', () => {
        const result = silenceBoundaries(peaks([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0]), 10);
        expect(result.trailingStart).toBe(9.5);
        expect(result.hasTrailing).toBe(false);
    });

    test('treats quiet peaks under the threshold as silence', () => {
        expect(silenceBoundaries(peaks([0.01, 0.5, 0.01, 0.01]), 4).leading).toBe(1);
    });

    test('reports nothing for fully silent or empty data', () => {
        const none = { leading: 0, trailingStart: 4, hasTrailing: false };
        expect(silenceBoundaries(peaks([0, 0, 0, 0]), 4)).toEqual(none);
        expect(silenceBoundaries(peaks([]), 4)).toEqual(none);
    });
});
