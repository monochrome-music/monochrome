import type { FrequencyPoint } from './biquad';

const octaveQ = (frequencies: readonly number[], i: number): string => {
    const prev = frequencies[Math.max(0, i - 1)] ?? 1;
    const next = frequencies[Math.min(frequencies.length - 1, i + 1)] ?? 1;
    const octaves = Math.log2(next / prev);
    const q = octaves > 0 ? Math.SQRT2 / (2 * Math.sinh((Math.LN2 / 2) * octaves)) : Math.SQRT2;
    return q.toFixed(2);
};

const preampLine = (preamp: number) => `Preamp: ${preamp.toFixed(1)} dB`;

export const formatGraphicEqFilters = (
    preamp: number,
    frequencies: readonly number[],
    gains: readonly number[]
): string =>
    [
        preampLine(preamp),
        ...frequencies.map(
            (freq, i) =>
                `Filter ${i + 1}: ON PK Fc ${freq} Hz Gain ${(gains[i] ?? 0).toFixed(1)} dB Q ${octaveQ(frequencies, i)}`
        ),
    ].join('\n');

export const formatGraphicEqApo = (preamp: number, frequencies: readonly number[], gains: readonly number[]): string =>
    [
        preampLine(preamp),
        `GraphicEQ: ${frequencies.map((freq, i) => `${freq} ${(gains[i] ?? 0).toFixed(1)}`).join('; ')}`,
    ].join('\n');

const parseFrequencyLabel = (label: string): number => {
    const normalized = label.trim().toLowerCase().replace(/\s+/g, '');
    if (normalized.endsWith('khz')) return Number.parseFloat(normalized.slice(0, -3)) * 1000;
    const withoutHz = normalized.replace(/hz$/, '');
    if (withoutHz.endsWith('k')) return Number.parseFloat(withoutHz.slice(0, -1)) * 1000;
    return Number.parseFloat(withoutHz);
};

const FILTER_LINE = /Filter\s+\d+:\s*ON\s+\w+\s+Fc\s+([\d.]+[kK]?)\s*(?:Hz)?\s+Gain\s+([+-]?[\d.]+)\s*dB/i;
const PAIR_LINE = /^([\d.]+)\s*([kK])?(?:Hz)?\s*[,\s\t]+([+-]?[\d.]+)/;

interface GraphicEqImport {
    preamp: number | null;
    points: FrequencyPoint[];
}

export const parseGraphicEqImport = (text: string): GraphicEqImport => {
    let preamp: number | null = null;
    const points: FrequencyPoint[] = [];
    for (const line of text.split('\n')) {
        const pre = line.match(/Preamp:\s*([-\d.]+)\s*dB/i);
        if (pre?.[1]) {
            preamp = parseFloat(pre[1]);
            continue;
        }
        const filter = line.match(FILTER_LINE);
        if (filter?.[1] && filter[2]) {
            points.push({ freq: parseFrequencyLabel(filter[1]), gain: parseFloat(filter[2]) });
            continue;
        }
        const pair = line.trim().match(PAIR_LINE);
        if (pair?.[1] && pair[3]) {
            points.push({ freq: parseFrequencyLabel(`${pair[1]}${pair[2] ?? ''}`), gain: parseFloat(pair[3]) });
        }
    }
    const valid = points
        .filter((p) => Number.isFinite(p.freq) && p.freq > 0 && Number.isFinite(p.gain))
        .sort((a, b) => a.freq - b.freq);
    return { preamp: preamp !== null && Number.isFinite(preamp) ? preamp : null, points: valid };
};

export const mapPointsToBands = (
    points: readonly FrequencyPoint[],
    frequencies: readonly number[],
    range: { min: number; max: number }
): number[] =>
    frequencies.map((freq) => {
        let closest = points[0];
        let best = Infinity;
        for (const point of points) {
            const distance = Math.abs(Math.log10(freq) - Math.log10(point.freq));
            if (distance < best) {
                best = distance;
                closest = point;
            }
        }
        return Math.max(range.min, Math.min(range.max, closest?.gain ?? 0));
    });
