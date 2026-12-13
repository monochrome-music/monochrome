import { createLineWriter } from './geometry';
import { DATA_POINTS, HISTORY_SIZE, type History } from './history';

const ROTATION = Math.PI / 6;
const COS = Math.cos(ROTATION);
const SIN = Math.sin(ROTATION);
const DEPTH = 2;

interface DrawCommand {
    start: number;
    count: number;
    colorIndex: number;
}

interface SceneGeometry {
    readonly vertices: Float32Array;
    readonly commands: readonly DrawCommand[];
}

interface SceneBuilder {
    build(history: History, width: number, height: number, kick: number): SceneGeometry;
}

export const createSceneBuilder = (): SceneBuilder => {
    const writer = createLineWriter(DATA_POINTS);
    const points = new Float32Array(DATA_POINTS * 2);
    const vertices = new Float32Array(HISTORY_SIZE * DATA_POINTS * 6 * 3);
    const commands: DrawCommand[] = Array.from({ length: HISTORY_SIZE }, () => ({ start: 0, count: 0, colorIndex: 0 }));

    return {
        build(history, width, height, kick) {
            const size =
                Math.max(
                    Math.abs(width * COS) + Math.abs(height * SIN),
                    Math.abs(width * SIN) + Math.abs(height * COS)
                ) * 1.15;
            const horizonY = size * 0.05;
            const frontY = size * 0.9;
            const b = (frontY - horizonY) / (1 - 1 / (1 + DEPTH));
            const a = frontY - b;
            const cx = width / 2;
            const cy = height / 2;
            const half = size / 2;
            const viewport = { width, height };
            let offset = 0;
            let used = 0;

            for (let i = HISTORY_SIZE - 1; i >= 0; i--) {
                const line = history.line((history.writeIndex + i) % HISTORY_SIZE);
                const z = 1 + (1 - i / (HISTORY_SIZE - 1)) * DEPTH;
                const scale = 1 / z;
                const y = a + b / z;
                const lineWidth = size * scale * 1.5;
                const margin = (size - lineWidth) * 0.5;
                const amp = 200 * scale;
                const thickness = Math.max(1, 8 * scale + kick * 3) / 2;

                for (let j = 0; j < DATA_POINTS; j++) {
                    const dx = margin + (history.xLookup[j] ?? 0) * lineWidth - half;
                    const dy = y - (line[j] ?? 0) * amp - half;
                    points[j * 2] = dx * COS - dy * SIN + cx;
                    points[j * 2 + 1] = dx * SIN + dy * COS + cy;
                }

                const written = writer.write(points, DATA_POINTS, thickness, viewport, vertices, offset);
                const command = commands[used];
                if (written === 0 || !command) continue;
                command.start = offset / 3;
                command.count = written / 3;
                command.colorIndex = i;
                used++;
                offset += written;
            }

            return { vertices: vertices.subarray(0, offset), commands: commands.slice(0, used) };
        },
    };
};
