export const volumeCurve = (linear: number, exponential: boolean): number =>
    exponential ? Math.pow(linear, 3) : linear;
