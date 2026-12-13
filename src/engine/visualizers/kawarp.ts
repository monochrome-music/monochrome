import type { Kawarp } from '@kawarp/core';
import type { VisualizerPreset } from './types';

const DEFAULTS = {
    warpIntensity: 1,
    blurPasses: 8,
    animationSpeed: 1,
    transitionDuration: 1000,
    saturation: 1.5,
    dithering: 0.008,
    scale: 1.25,
};

const BEAT_THRESHOLD = 0.75;
const SPEED_MULTIPLIER = 4;
const BOOSTED_SCALE = DEFAULTS.scale + 0.02;
const SCALE_LERP_UP = 0.5;
const SCALE_LERP_DOWN = 0.12;
const SCALE_THRESHOLD = 0.001;
const ANALYSIS_INTERVAL = 100;
const SILENCE_HOLD = 500;
const CACHE_BUST_PARAM = 'not-from-cache-please';

const peakAmplitude = (samples: Uint8Array): number => {
    let peak = 0;
    for (const sample of samples) {
        const amplitude = Math.abs(sample - 128) / 128;
        if (amplitude > peak) {
            peak = amplitude;
            if (peak > BEAT_THRESHOLD) break;
        }
    }
    return peak;
};

const withCacheBust = (url: string): string => `${url}${url.includes('?') ? '&' : '?'}${CACHE_BUST_PARAM}`;

export const createKawarpPreset = (): VisualizerPreset => {
    let kawarp: Kawarp | null = null;
    let analyser: AnalyserNode | null = null;
    let samples = new Uint8Array(0);
    let disposed = false;
    let playing = false;
    let cover: string | null = null;
    let currentScale = DEFAULTS.scale;
    let targetScale = DEFAULTS.scale;
    let lastAnalysis = 0;
    let lastSound = 0;

    const loadCover = (): void => {
        if (kawarp && cover) kawarp.loadImage(withCacheBust(cover)).catch(() => undefined);
    };

    const setPlaying = (next: boolean): void => {
        if (!kawarp || next === playing) return;
        playing = next;
        if (next) kawarp.start();
        else kawarp.stop();
    };

    const analyse = (now: number): void => {
        if (!kawarp || !analyser) return;
        analyser.getByteTimeDomainData(samples);
        const peak = peakAmplitude(samples);
        if (peak > 0) lastSound = now;
        setPlaying(now - lastSound < SILENCE_HOLD);
        const isBeat = peak > BEAT_THRESHOLD;
        kawarp.animationSpeed = isBeat ? DEFAULTS.animationSpeed * SPEED_MULTIPLIER : DEFAULTS.animationSpeed;
        targetScale = isBeat ? BOOSTED_SCALE : DEFAULTS.scale;
        lastAnalysis = now;
    };

    return {
        blendsOver: true,
        async mount(canvas, node) {
            const { Kawarp: KawarpRenderer } = await import('@kawarp/core');
            if (disposed) return;
            analyser = node;
            samples = new Uint8Array(node.frequencyBinCount);
            kawarp = new KawarpRenderer(canvas, { ...DEFAULTS });
            loadCover();
            lastSound = performance.now();
            setPlaying(true);
        },
        frame({ now }) {
            if (!kawarp) return;
            if (now - lastAnalysis >= ANALYSIS_INTERVAL) analyse(now);
            const diff = targetScale - currentScale;
            if (Math.abs(diff) <= SCALE_THRESHOLD) return;
            currentScale += diff * (diff > 0 ? SCALE_LERP_UP : SCALE_LERP_DOWN);
            kawarp.scale = currentScale;
        },
        resize() {
            kawarp?.resize();
        },
        setCover(url) {
            if (!url || url === cover) return;
            cover = url;
            loadCover();
        },
        destroy() {
            disposed = true;
            kawarp?.stop();
            kawarp?.dispose();
            kawarp = null;
            analyser = null;
        },
    };
};
