import { paintBackground } from './background';
import type { VisualizerPreset } from './types';

interface Particle {
    x: number;
    y: number;
    readonly vx: number;
    readonly vy: number;
    readonly baseSize: number;
}

const PARTICLE_COUNT = 180;

const spawn = (width: number, height: number): Particle[] =>
    Array.from({ length: PARTICLE_COUNT }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 2,
        vy: (Math.random() - 0.5) * 2,
        baseSize: Math.random() * 3 + 1,
    }));

const wrap = (value: number, max: number): number => {
    if (value < 0) return max;
    if (value > max) return 0;
    return value;
};

export const createParticlesPreset = (): VisualizerPreset => {
    let ctx: CanvasRenderingContext2D | null = null;
    let particles: Particle[] = [];

    const drawLinks = (
        context: CanvasRenderingContext2D,
        index: number,
        maxDist: number,
        kick: number,
        intensity: number,
        sensitivity: number
    ): void => {
        const p = particles[index];
        if (!p) return;
        const maxDistSq = maxDist * maxDist;
        for (let j = index + 1; j < particles.length; j++) {
            const other = particles[j];
            if (!other) continue;
            const dx = p.x - other.x;
            if (Math.abs(dx) > maxDist) continue;
            const dy = p.y - other.y;
            const distSq = dx * dx + dy * dy;
            if (distSq >= maxDistSq) continue;
            const falloff = 1 - Math.sqrt(distSq) / maxDist;
            context.beginPath();
            context.lineWidth = falloff * (1 + kick * 1.5 * sensitivity);
            context.globalAlpha = falloff * (0.3 + intensity * 0.2 + kick * 0.3 * sensitivity);
            context.moveTo(p.x, p.y);
            context.lineTo(other.x, other.y);
            context.stroke();
        }
    };

    return {
        mount(canvas) {
            ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Canvas 2D unavailable');
        },
        frame({ width, height, stats, primaryColor, mode, isDark }) {
            const context = ctx;
            if (!context) return;
            const { kick, intensity } = stats;
            const sensitivity = stats.sensitivity || 1;
            paintBackground(context, width, height, isDark, mode === 'blended');
            if (particles.length !== PARTICLE_COUNT) particles = spawn(width, height);

            context.save();
            if (kick > 0.1) {
                const shake = kick * 8 * sensitivity;
                context.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
            }
            context.fillStyle = primaryColor;
            context.strokeStyle = primaryColor;

            const maxDist = 150 + intensity * 50 + kick * 50 * sensitivity;
            const speed = 1 + intensity * 2 + kick * 8 * sensitivity;
            const size = 1 + intensity * 0.5 + kick * 0.8 * sensitivity;

            particles.forEach((p, i) => {
                p.x += p.vx * speed;
                p.y += p.vy * speed;
                if (kick > 0.3) {
                    p.x += (Math.random() - 0.5) * kick * 2 * sensitivity;
                    p.y += (Math.random() - 0.5) * kick * 2 * sensitivity;
                }
                p.x = wrap(p.x, width);
                p.y = wrap(p.y, height);
                context.globalAlpha = 0.4 + intensity * 0.2 + kick * 0.15 * sensitivity;
                context.beginPath();
                context.arc(p.x, p.y, p.baseSize * size, 0, Math.PI * 2);
                context.fill();
                drawLinks(context, i, maxDist, kick, intensity, sensitivity);
            });
            context.restore();
        },
        resize() {},
        destroy() {
            ctx = null;
            particles = [];
        },
    };
};
