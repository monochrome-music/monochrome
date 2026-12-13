const MIN_FREQ = 40;
const MAX_FREQ = 22000;
const RISE = 0.25;
const FALL = 0.08;
const GATE = 0.5;
const VOLUME_DECAY = 0.995;

export interface Spectrum {
    process(frequency: Uint8Array): Float32Array;
}

const bandAverage = (frequency: Uint8Array, startBin: number, endBin: number): number => {
    let sum = 0;
    let count = 0;
    for (let k = startBin; k < endBin && k < frequency.length; k++) {
        sum += frequency[k] ?? 0;
        count++;
    }
    if (count > 0) return sum / count;
    return frequency[startBin] ?? 0;
};

export const createSpectrum = (columns: number, sampleRate: number): Spectrum => {
    const smoothed = new Float32Array(columns);
    const result = new Float32Array(columns);
    const center = Math.floor(columns / 2);
    let maxVolume = 100;

    const smooth = (index: number, target: number): void => {
        const prev = smoothed[index] ?? 0;
        smoothed[index] = prev + (target - prev) * (target > prev ? RISE : FALL);
    };

    return {
        process(frequency) {
            const binSize = sampleRate / (frequency.length * 2);
            let peak = 0;

            for (let i = 0; i < center; i++) {
                const p = i / (center - 1);
                const startFreq = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, p);
                const endFreq = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, (i + 1) / (center - 1));
                const startBin = Math.max(1, Math.floor(startFreq / binSize));
                const endBin = Math.max(startBin + 1, Math.floor(endFreq / binSize));
                const value = bandAverage(frequency, startBin, endBin) * (1 + p * 1.8);
                if (value > peak) peak = value;
                smooth(center - 1 - i, value);
                smooth(center + i, value);
            }

            maxVolume = Math.max(maxVolume * VOLUME_DECAY, peak, 40);
            const norm = 200 / maxVolume;

            for (let c = 0; c < columns; c++) {
                const v = ((smoothed[c] ?? 0) * norm) / 255;
                const gated = v < GATE ? 0 : (v - GATE) / (1 - GATE);
                result[c] = Math.pow(Math.min(1, gated), 2.2);
            }
            return result;
        },
    };
};
