export type Rgb = readonly [number, number, number];

const toHsl = ([r, g, b]: Rgb): [number, number, number] => {
    const [rn, gn, bn] = [r / 255, g / 255, b / 255];
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    return [0, s, l];
};

const lightnessScore = (l: number) => 0.5 - Math.abs(l - 0.5);

export const vibrantColor = (pixels: ArrayLike<number>): Rgb | null => {
    let strict: { rgb: Rgb; s: number; l: number } | null = null;
    let loose: { rgb: Rgb; s: number; l: number } | null = null;
    const better = (a: typeof strict, s: number, l: number) =>
        !a || s > a.s || (s === a.s && lightnessScore(l) > lightnessScore(a.l));
    for (let i = 0; i + 3 < pixels.length; i += 4) {
        if ((pixels[i + 3] ?? 0) < 125) continue;
        const rgb: Rgb = [pixels[i] ?? 0, pixels[i + 1] ?? 0, pixels[i + 2] ?? 0];
        const [, s, l] = toHsl(rgb);
        if (s >= 0.3 && l >= 0.3 && l <= 0.8) {
            if (better(strict, s, l)) strict = { rgb, s, l };
        } else if (l > 0.1 && l < 0.95 && better(loose, s, l)) {
            loose = { rgb, s, l };
        }
    }
    return (strict ?? loose)?.rgb ?? null;
};

const brightness = ([r, g, b]: Rgb) => (r * 299 + g * 587 + b * 114) / 1000;

export const accentFor = (color: Rgb, light: boolean): { accent: Rgb; onAccent: '#000' | '#fff' } => {
    const lighten = (channel: number) => Math.min(255, Math.max(channel + 1, Math.floor(channel * 1.15)));
    const darken = (channel: number) => Math.floor(channel * 0.87);
    let accent = color;
    if (light) {
        while (brightness(accent) > 130) accent = [darken(accent[0]), darken(accent[1]), darken(accent[2])];
    } else {
        while (brightness(accent) < 80 && accent.some((channel) => channel < 255)) {
            accent = [lighten(accent[0]), lighten(accent[1]), lighten(accent[2])];
        }
    }
    return { accent, onAccent: brightness(accent) > 128 ? '#000' : '#fff' };
};
