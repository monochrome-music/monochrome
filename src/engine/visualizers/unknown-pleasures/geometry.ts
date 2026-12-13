import { hexToRgb } from '../color';

const MIN_SEGMENT = 0.001;

export const buildPalette = (color: string, size: number): Float32Array => {
    const [r, g, b] = hexToRgb(color);
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    const saturate = (value: number, sat: number) =>
        Math.max(0, Math.min(255, (gray + (value - gray) * sat) | 0)) / 255;
    const palette = new Float32Array(size * 3);
    for (let i = 0; i < size; i++) {
        const sat = 3 - 2 * (i / (size - 1));
        palette[i * 3] = saturate(r, sat);
        palette[i * 3 + 1] = saturate(g, sat);
        palette[i * 3 + 2] = saturate(b, sat);
    }
    return palette;
};

const computeNormals = (points: Float32Array, count: number, normals: Float32Array, valid: Uint8Array): void => {
    for (let i = 0; i < count - 1; i++) {
        const dx = (points[i * 2 + 2] ?? 0) - (points[i * 2] ?? 0);
        const dy = (points[i * 2 + 3] ?? 0) - (points[i * 2 + 1] ?? 0);
        const len = Math.sqrt(dx * dx + dy * dy);
        valid[i] = len < MIN_SEGMENT ? 0 : 1;
        normals[i * 2] = len < MIN_SEGMENT ? 0 : -dy / len;
        normals[i * 2 + 1] = len < MIN_SEGMENT ? -1 : dx / len;
    }
};

interface LineWriter {
    write(
        points: Float32Array,
        count: number,
        thickness: number,
        size: { readonly width: number; readonly height: number },
        out: Float32Array,
        offset: number
    ): number;
}

export const createLineWriter = (maxPoints: number): LineWriter => {
    const normals = new Float32Array(maxPoints * 2);
    const valid = new Uint8Array(maxPoints);
    const miter = new Float32Array(4);

    const join = (segment: number, neighbour: number, hasNeighbour: boolean, slot: number): void => {
        const nx = normals[segment * 2] ?? 0;
        const ny = normals[segment * 2 + 1] ?? 0;
        const useNeighbour = hasNeighbour && valid[neighbour] === 1;
        let mx = nx + (useNeighbour ? (normals[neighbour * 2] ?? 0) : nx);
        let my = ny + (useNeighbour ? (normals[neighbour * 2 + 1] ?? 0) : ny);
        const ml = Math.sqrt(mx * mx + my * my);
        if (ml > MIN_SEGMENT) {
            mx /= ml;
            my /= ml;
        }
        miter[slot] = mx;
        miter[slot + 1] = my;
    };

    return {
        write(points, count, thickness, size, out, offset) {
            if (count < 2) return 0;
            computeNormals(points, count, normals, valid);
            const wInv = 2 / size.width;
            const hInv = 2 / size.height;
            const clipX = (x: number) => x * wInv - 1;
            const clipY = (y: number) => 1 - y * hInv;
            let ptr = offset;
            const push = (x: number, y: number, edge: number) => {
                out[ptr++] = x;
                out[ptr++] = y;
                out[ptr++] = edge;
            };

            for (let i = 0; i < count - 1; i++) {
                join(i, i - 1, i > 0, 0);
                join(i, i + 1, i < count - 2, 2);
                const x1 = points[i * 2] ?? 0;
                const y1 = points[i * 2 + 1] ?? 0;
                const x2 = points[i * 2 + 2] ?? 0;
                const y2 = points[i * 2 + 3] ?? 0;
                const m1x = (miter[0] ?? 0) * thickness;
                const m1y = (miter[1] ?? 0) * thickness;
                const m2x = (miter[2] ?? 0) * thickness;
                const m2y = (miter[3] ?? 0) * thickness;
                const ax = clipX(x1 - m1x);
                const ay = clipY(y1 - m1y);
                const bx = clipX(x1 + m1x);
                const by = clipY(y1 + m1y);
                const cx = clipX(x2 - m2x);
                const cy = clipY(y2 - m2y);
                const dx = clipX(x2 + m2x);
                const dy = clipY(y2 + m2y);
                push(ax, ay, -1);
                push(bx, by, 1);
                push(cx, cy, -1);
                push(bx, by, 1);
                push(dx, dy, 1);
                push(cx, cy, -1);
            }
            return ptr - offset;
        },
    };
};
