export const paintBackground = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    isDark: boolean,
    blended: boolean
): void => {
    ctx.clearRect(0, 0, width, height);
    if (blended) return;
    ctx.fillStyle = isDark ? '#050505' : '#e6e6e6';
    ctx.fillRect(0, 0, width, height);
};
