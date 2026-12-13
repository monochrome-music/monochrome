import { paintBackground } from '../background';
import { hexToRgb } from '../color';
import type { VisualizerFrame, VisualizerPreset } from '../types';
import { createGridOverlay, type GridOverlay } from './grid-overlay';
import { createSpectrum, type Spectrum } from './spectrum';

const COLUMNS = 48;
const START_SCALE = 2;
const END_SCALE = 0.05;

const shade = (hex: string, factor: number): string => {
    const [r, g, b] = hexToRgb(hex).map((v) => Math.min(255, Math.max(0, Math.round(v * factor))));
    return `rgb(${r},${g},${b})`;
};

const drawCapsule = (ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number): void => {
    ctx.beginPath();
    if (h < w) {
        ctx.arc(cx, cy, Math.max(0.5, h / 2), 0, Math.PI * 2);
        ctx.fill();
        return;
    }
    const halfH = h / 2;
    const r = w / 2;
    ctx.arc(cx, cy - halfH + r, r, Math.PI, 0);
    ctx.lineTo(cx + r, cy + halfH - r);
    ctx.arc(cx, cy + halfH - r, r, 0, Math.PI);
    ctx.lineTo(cx - r, cy - halfH + r);
    ctx.closePath();
    ctx.fill();
};

const columnX = (p: number, startX: number, totalW: number): number => {
    const delta = END_SCALE - START_SCALE;
    const integral = START_SCALE * p + 0.5 * delta * p * p;
    return startX + (integral / (START_SCALE + 0.5 * delta)) * totalW;
};

const drawBars = (ctx: CanvasRenderingContext2D, data: Float32Array, frame: VisualizerFrame): void => {
    const { width, height, primaryColor } = frame;
    const { kick } = frame.stats;
    const centerX = width / 2;
    const centerY = height * 0.35;
    const startX = width * 0.05;
    const totalW = width * 0.9;
    const baseBarW = (totalW / COLUMNS) * 0.7;

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.transform(1, -0.08, 0.2, 1, 0, 0);
    ctx.translate(-centerX, -centerY);
    if (kick > 0.1) {
        const shake = kick * 8;
        ctx.translate((Math.random() - 0.5) * 2 * shake, (Math.random() - 0.5) * shake);
    }

    for (let c = 0; c < COLUMNS; c++) {
        const value = data[c] ?? 0;
        if (value < 0.01) continue;
        const p = c / (COLUMNS - 1);
        const scale = START_SCALE + (END_SCALE - START_SCALE) * p;
        const h = value * height * scale;
        if (h < 1) continue;
        ctx.fillStyle = shade(primaryColor, 0.75 + Math.abs(Math.sin(c * 127.1)) * 0.25);
        ctx.shadowBlur = 30 + value * 50;
        ctx.shadowColor = primaryColor;
        drawCapsule(ctx, columnX(p, startX, totalW), centerY, baseBarW * scale, h);
    }
    ctx.restore();
};

export const createLcdPreset = (): VisualizerPreset => {
    let ctx: CanvasRenderingContext2D | null = null;
    let spectrum: Spectrum | null = null;
    let overlay: GridOverlay | null = null;

    return {
        mount(canvas, analyser) {
            ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Canvas 2D unavailable');
            spectrum = createSpectrum(COLUMNS, analyser.context.sampleRate);
            overlay = canvas.parentElement ? createGridOverlay(canvas.parentElement) : null;
        },
        frame(frame) {
            if (!ctx || !spectrum) return;
            paintBackground(ctx, frame.width, frame.height, frame.isDark, frame.mode === 'blended');
            drawBars(ctx, spectrum.process(frame.frequency), frame);
            overlay?.render(frame.width, frame.height);
        },
        resize() {},
        destroy() {
            overlay?.destroy();
            overlay = null;
            spectrum = null;
            ctx = null;
        },
    };
};
