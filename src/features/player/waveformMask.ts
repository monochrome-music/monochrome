const WIDTH = 1000;
const HEIGHT = 56;
const BAR_PITCH = 3;
const BAR_FILL = 0.65;

export const waveformMask = (peaks: Float32Array): string | null => {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx || !peaks.length) return null;
    const bars = Math.min(peaks.length, Math.floor(WIDTH / BAR_PITCH));
    const perBar = Math.max(1, Math.floor(peaks.length / bars));
    const slot = WIDTH / bars;
    const barWidth = Math.max(1.5, slot * BAR_FILL);
    for (let i = 0; i < bars; i++) {
        const level = Math.max(...peaks.subarray(i * perBar, Math.min(peaks.length, (i + 1) * perBar)), 0);
        const height = Math.max(2, level * HEIGHT * 0.85);
        ctx.beginPath();
        ctx.roundRect(i * slot, (HEIGHT - height) / 2, barWidth, height, Math.min(barWidth, height) / 2);
        ctx.fill();
    }
    return canvas.toDataURL('image/png');
};
