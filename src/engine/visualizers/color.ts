export type Rgb = readonly [number, number, number];

const channel = (hex: string, start: number): number => {
    const value = parseInt(hex.slice(start, start + 2), 16);
    return Number.isNaN(value) ? 255 : value;
};

export const hexToRgb = (hex: string): Rgb => [channel(hex, 1), channel(hex, 3), channel(hex, 5)];
