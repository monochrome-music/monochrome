import { biquadResponseDb, type EqBand, type FrequencyPoint } from './biquad';

const MAX_BOOST = 30;
const MAX_CUT = 30;
const MIN_Q = 0.6;
const DEFAULT_SAMPLE_RATE = 48000;

const interpolate = (freq: number, data: readonly FrequencyPoint[]): number => {
    const first = data[0];
    const last = data[data.length - 1];
    if (!first || !last) return 0;
    if (freq <= first.freq) return first.gain;
    if (freq >= last.freq) return last.gain;
    for (let i = 0; i < data.length - 1; i++) {
        const a = data[i];
        const b = data[i + 1];
        if (a && b && freq >= a.freq && freq <= b.freq) {
            return a.gain + ((freq - a.freq) / (b.freq - a.freq)) * (b.gain - a.gain);
        }
    }
    return 0;
};

export const normalizationOffset = (
    measurement: readonly FrequencyPoint[],
    target: readonly FrequencyPoint[] | null
): number => {
    const inBand = measurement.filter((p) => p.freq >= 250 && p.freq <= 2500);
    const measured = inBand.reduce((sum, p) => sum + p.gain, 0);
    if (!target) return inBand.length ? measured / inBand.length : interpolate(1000, measurement);
    if (!inBand.length) return interpolate(1000, target) - interpolate(1000, measurement);
    const expected = inBand.reduce((sum, p) => sum + interpolate(p.freq, target), 0);
    return expected / inBand.length - measured / inBand.length;
};

const weightFor = (freq: number): number => (freq < 300 ? 1.5 : freq < 4000 ? 1 : freq < 8000 ? 0.5 : 0.25);

interface Peak {
    deviation: number;
    freq: number;
    index: number;
}

const findPeak = (err: readonly FrequencyPoint[], minFreq: number, maxFreq: number): Peak => {
    let weighted = 0;
    const peak: Peak = { deviation: 0, freq: 1000, index: 0 };
    err.forEach((p, j) => {
        if (p.freq < minFreq || p.freq > maxFreq) return;
        const prev = err[j - 1];
        const next = err[j + 1];
        const v = prev && next ? (prev.gain + p.gain + next.gain) / 3 : p.gain;
        const w = Math.abs(v * weightFor(p.freq));
        if (w > Math.abs(weighted)) {
            weighted = w;
            peak.deviation = v;
            peak.freq = p.freq;
            peak.index = j;
        }
    });
    return peak;
};

const bandQ = (err: readonly FrequencyPoint[], peak: Peak, gain: number, maxQ: number): number => {
    const threshold = Math.abs(peak.deviation / 2);
    let lower: number | null = null;
    let upper: number | null = null;
    for (let k = peak.index; k >= 0; k--) {
        const p = err[k];
        if (p && Math.abs(p.gain) < threshold) {
            lower = p.freq;
            break;
        }
    }
    for (let k = peak.index; k < err.length; k++) {
        const p = err[k];
        if (p && Math.abs(p.gain) < threshold) {
            upper = p.freq;
            break;
        }
    }
    const f = peak.freq;
    if (lower === null && upper !== null) lower = (f * f) / upper;
    else if (upper === null && lower !== null) upper = (f * f) / lower;
    else if (lower === null || upper === null) {
        lower = f / Math.SQRT2;
        upper = f * Math.SQRT2;
    }
    const bandwidth = Math.max(0.1, Math.log2(upper / Math.max(1, lower)));
    let q = Math.sqrt(Math.pow(2, bandwidth)) / (Math.pow(2, bandwidth) - 1);
    q = Math.max(MIN_Q, Math.min(maxQ, q));
    if (f > 5000 && q > 3) q = 3;
    if (gain > 0 && q > 2) q = 2;
    return q;
};

interface AutoEqOptions {
    maxFreq?: number;
    minFreq?: number;
    maxQ?: number;
    sampleRate?: number;
}

export const runAutoEq = (
    measurement: readonly FrequencyPoint[],
    target: readonly FrequencyPoint[],
    bandCount: number,
    { maxFreq = 16000, minFreq = 20, maxQ = 5, sampleRate = DEFAULT_SAMPLE_RATE }: AutoEqOptions = {}
): EqBand[] => {
    if (minFreq > maxFreq) return [];
    const offset = normalizationOffset(measurement, target);
    let err = measurement.map((p) => ({ freq: p.freq, gain: p.gain + offset - interpolate(p.freq, target) }));
    if (!err.some((p) => p.freq >= minFreq && p.freq <= maxFreq)) return [];
    const out: EqBand[] = [];
    for (let i = 0; i < bandCount; i++) {
        const peak = findPeak(err, minFreq, maxFreq);
        const safeBoost = peak.freq > 6000 ? 3 : peak.freq > 3000 ? 6 : MAX_BOOST;
        const gain = Math.max(-MAX_CUT, Math.min(safeBoost, -peak.deviation));
        if (Math.abs(gain) < 0.2) break;
        const band: EqBand = {
            id: i,
            type: 'peaking',
            freq: peak.freq,
            gain,
            q: bandQ(err, peak, gain, maxQ),
            enabled: true,
            channel: 'stereo',
        };
        const cumulative = out.reduce((sum, b) => sum + biquadResponseDb(peak.freq, b, sampleRate), gain);
        if (cumulative > MAX_BOOST) {
            band.gain = gain - (cumulative - MAX_BOOST);
            if (band.gain < 0.2) continue;
        }
        out.push(band);
        err = err.map((p) => ({ ...p, gain: p.gain + biquadResponseDb(p.freq, band, sampleRate) }));
    }
    return out.sort((a, b) => a.freq - b.freq).map((b, i) => ({ ...b, id: i }));
};
