import { describe, expect, test } from 'vitest';
import { extractPeaks } from './waveform';

describe('extractPeaks', () => {
    test('takes four normalized peaks per second', () => {
        const channel = new Float32Array(8000 * 2);
        channel.fill(0.25, 0, 4000);
        channel.fill(-0.5, 4000, 8000);
        const peaks = extractPeaks(channel, 2);
        expect(peaks).toHaveLength(8);
        expect(Array.from(peaks.subarray(0, 4))).toEqual([0.5, 0.5, 1, 1]);
        expect(peaks[7]).toBe(0);
    });

    test('caps long tracks at a thousand peaks', () => {
        expect(extractPeaks(new Float32Array(8000 * 600), 600)).toHaveLength(1000);
    });
});
