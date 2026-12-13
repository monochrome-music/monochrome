import { delay } from '@/lib/async';

const CURVE_POINTS = 128;
const FRAME_MS = 16;

const equalPowerCurves = (startGain: number, points = CURVE_POINTS): [Float32Array, Float32Array] => {
    const out = new Float32Array(points);
    const into = new Float32Array(points);
    for (let i = 0; i < points; i++) {
        const angle = ((i / (points - 1)) * Math.PI) / 2;
        out[i] = startGain * Math.cos(angle);
        into[i] = Math.sin(angle);
    }
    return [out, into];
};

const manualFade = async (
    out: AudioParam,
    into: AudioParam,
    startGain: number,
    durationMs: number,
    isCurrent: () => boolean
): Promise<void> => {
    const startedAt = performance.now();
    while (isCurrent()) {
        const progress = Math.min(1, (performance.now() - startedAt) / durationMs);
        const angle = (progress * Math.PI) / 2;
        try {
            out.value = startGain * Math.cos(angle);
            into.value = Math.sin(angle);
        } catch {
            return;
        }
        if (progress >= 1) return;
        await delay(FRAME_MS);
    }
};

export const runEqualPowerFade = async (
    ctx: BaseAudioContext,
    out: AudioParam,
    into: AudioParam,
    seconds: number,
    isCurrent: () => boolean
): Promise<void> => {
    const startGain = out.value;
    const durationMs = seconds * 1000;
    const [outCurve, inCurve] = equalPowerCurves(startGain);
    try {
        const startAt = ctx.currentTime;
        out.cancelScheduledValues(startAt);
        into.cancelScheduledValues(startAt);
        out.value = startGain;
        into.value = 0;
        out.setValueCurveAtTime(outCurve, startAt, seconds);
        into.setValueCurveAtTime(inCurve, startAt, seconds);
    } catch {
        return manualFade(out, into, startGain, durationMs, isCurrent);
    }
    await delay(durationMs);
};

export const waitUntil = async (condition: () => boolean, isCurrent: () => boolean): Promise<void> => {
    while (isCurrent() && !condition()) await delay(FRAME_MS);
};
