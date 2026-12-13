export const VIRTUALIZE_THRESHOLD = 1500;
const MAX_RENDERED = 1000;
const CHUNK = 200;

export interface QueueWindow {
    start: number;
    end: number;
}

export const initialWindow = (count: number, current: number): QueueWindow => {
    if (count <= VIRTUALIZE_THRESHOLD) return { start: 0, end: count };
    const start = Math.max(0, Math.floor((current - MAX_RENDERED / 2) / 100) * 100);
    return { start, end: Math.min(count, start + MAX_RENDERED) };
};

export const growDown = ({ start, end }: QueueWindow, count: number): QueueWindow => {
    if (end >= count) return { start, end };
    const next = Math.min(count, end + CHUNK);
    return { start: next - start > MAX_RENDERED ? start + CHUNK : start, end: next };
};

export const growUp = ({ start, end }: QueueWindow): QueueWindow => {
    if (start <= 0) return { start, end };
    const next = Math.max(0, start - CHUNK);
    return { start: next, end: end - next > MAX_RENDERED ? end - CHUNK : end };
};

export const clampWindow = (window: QueueWindow, count: number): QueueWindow =>
    count <= VIRTUALIZE_THRESHOLD
        ? { start: 0, end: count }
        : { start: Math.min(window.start, Math.max(0, count - 1)), end: Math.min(count, window.end) };

export const rowPitch = (firstTop: number, lastTop: number, count: number, height: number): number => {
    if (count <= 0) return 0;
    if (count === 1) return height;
    return (lastTop - firstTop) / (count - 1);
};

export const windowAround = (window: QueueWindow, count: number, index: number): QueueWindow => {
    const target = Math.min(Math.max(0, index), Math.max(0, count - 1));
    if (target >= window.start && target < window.end) return window;
    return initialWindow(count, target);
};
