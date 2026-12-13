import { describe, expect, test } from 'vitest';
import { createBeatState, smartSensitivity, updateBeat } from './beat';

const spectrum = (bass: number): Uint8Array => {
    const data = new Uint8Array(512);
    data.fill(bass, 1, 6);
    return data;
};

const input = (bass: number, now: number) => ({
    frequency: spectrum(bass),
    binSize: 48000 / 1024,
    volume: 0.1,
    now,
    smartIntensity: false,
    sensitivity: 0.8,
});

describe('beat detection', () => {
    test('kicks on a sharp bass rise', () => {
        const state = createBeatState();
        updateBeat(state, input(255, 1000));
        expect(state.intensity).toBeCloseTo(10);
        expect(state.kick).toBe(1);
        expect(state.lastBeatTime).toBe(1000);
        expect(state.sensitivity).toBe(0.8);
    });

    test('decays the kick in silence', () => {
        const state = createBeatState();
        updateBeat(state, input(255, 1000));
        updateBeat(state, input(0, 1016));
        expect(state.kick).toBeCloseTo(0.95);
        expect(state.intensity).toBe(0);
    });

    test('debounces beats closer than 50ms', () => {
        const state = createBeatState();
        updateBeat(state, input(120, 1000));
        updateBeat(state, input(255, 1020));
        expect(state.lastBeatTime).toBe(1000);
    });

    test('scales sensitivity with energy when smart intensity is on', () => {
        expect(smartSensitivity(0.1)).toBe(0.1);
        expect(smartSensitivity(0.3)).toBeCloseTo(0.4);
        expect(smartSensitivity(0.5)).toBe(0.7);
        const state = createBeatState();
        updateBeat(state, { ...input(0, 0), smartIntensity: true });
        expect(state.sensitivity).toBe(smartSensitivity(state.energyAverage));
    });
});
