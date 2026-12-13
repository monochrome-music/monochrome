import type { FrequencyPoint } from './biquad';

const SAMPLE_RATE = 48000;
const DURATION = 5;
const FADE = 0.1;
const SETTLE = 0.3;
const AMPLITUDE = 0.04;
const FFT_SIZE = 8192;
const POINTS_PER_OCTAVE = 24;
const REFERENCE_DB = 75;

export const fillPinkNoise = (data: Float32Array, sampleRate: number, random: () => number = Math.random): void => {
    const duration = data.length / sampleRate;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < data.length; i++) {
        const white = random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
        b6 = white * 0.115926;
        const t = i / sampleRate;
        const envelope = t < FADE ? t / FADE : t > duration - FADE ? (duration - t) / FADE : 1;
        data[i] = pink * AMPLITUDE * envelope;
    }
};

export const spectrumToPoints = (average: ArrayLike<number>, binHz: number): FrequencyPoint[] => {
    const points: FrequencyPoint[] = [];
    for (let freq = 20; freq <= 20000; freq *= Math.pow(2, 1 / POINTS_PER_OCTAVE)) {
        const bin = Math.round(freq / binHz);
        if (bin < 0 || bin >= average.length) continue;
        const lo = Math.max(0, bin - 2);
        const hi = Math.min(average.length - 1, bin + 2);
        let sum = 0;
        for (let k = lo; k <= hi; k++) sum += average[k] ?? 0;
        points.push({ freq, gain: sum / (hi - lo + 1) });
    }
    const mid = points.filter((p) => p.freq >= 500 && p.freq <= 2000);
    const midAverage = mid.length ? mid.reduce((sum, p) => sum + p.gain, 0) / mid.length : 0;
    const offset = REFERENCE_DB - midAverage;
    return points.map((p) => ({ freq: p.freq, gain: p.gain + offset }));
};

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

export const measureRoom = async (onProgress: (percent: number) => void): Promise<FrequencyPoint[]> => {
    const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
    try {
        const sampleRate = ctx.sampleRate;
        const buffer = ctx.createBuffer(1, sampleRate * DURATION, sampleRate);
        fillPinkNoise(buffer.getChannelData(0), sampleRate);
        const noise = ctx.createBufferSource();
        noise.buffer = buffer;
        noise.connect(ctx.destination);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = FFT_SIZE;
        analyser.smoothingTimeConstant = 0.3;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const frame = new Float32Array(analyser.frequencyBinCount);
        const sum = new Float64Array(analyser.frequencyBinCount);
        let frames = 0;
        noise.start();
        const start = ctx.currentTime;
        for (let elapsed = 0; elapsed < DURATION; elapsed = ctx.currentTime - start) {
            onProgress(Math.round((elapsed / DURATION) * 100));
            if (elapsed > SETTLE) {
                analyser.getFloatFrequencyData(frame);
                frame.forEach((value, j) => {
                    if (value !== -Infinity) sum[j] = (sum[j] ?? 0) + value;
                });
                frames++;
            }
            await nextFrame();
        }
        noise.stop();
        if (frames === 0) throw new Error('No frames captured');
        return spectrumToPoints(
            sum.map((value) => value / frames),
            sampleRate / analyser.fftSize
        );
    } finally {
        stream.getTracks().forEach((track) => track.stop());
        if (ctx.state !== 'closed') void ctx.close().catch(() => undefined);
    }
};
