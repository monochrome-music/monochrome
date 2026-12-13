import { normalizationOffset } from '@/engine/audio/autoeq-engine';
import { biquadResponseDb, type EqBand, type FrequencyPoint } from '@/engine/audio/biquad';

export const normalizedMeasurement = (
    measurement: readonly FrequencyPoint[],
    target: readonly FrequencyPoint[]
): FrequencyPoint[] => {
    const offset = normalizationOffset(measurement, target);
    return measurement.map((p) => ({ freq: p.freq, gain: p.gain + offset }));
};

export const correctedCurve = (
    measurement: readonly FrequencyPoint[],
    bands: readonly EqBand[],
    sampleRate: number
): FrequencyPoint[] =>
    measurement.map((p) => ({
        freq: p.freq,
        gain: bands.reduce((sum, band) => sum + biquadResponseDb(p.freq, band, sampleRate), p.gain),
    }));
