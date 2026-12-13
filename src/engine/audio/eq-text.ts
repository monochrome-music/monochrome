import type { FilterKind } from './biquad';

interface TextFilter {
    type: FilterKind;
    freq: number;
    gain: number;
    q: number;
}

interface ParsedEq {
    preamp: number;
    filters: TextFilter[];
}

const TYPE_CODES: Record<string, FilterKind> = {
    PK: 'peaking',
    LS: 'lowshelf',
    LSC: 'lowshelf',
    LSF: 'lowshelf',
    HS: 'highshelf',
    HSC: 'highshelf',
    HSF: 'highshelf',
};

const typeCode = (type: FilterKind): string => (type === 'lowshelf' ? 'LSC' : type === 'highshelf' ? 'HSC' : 'PK');

export const formatEqText = (preamp: number, filters: readonly TextFilter[]): string =>
    [
        `Preamp: ${preamp.toFixed(1)} dB`,
        ...filters.map(
            (f, i) =>
                `Filter ${i + 1}: ON ${typeCode(f.type)} Fc ${f.freq} Hz Gain ${f.gain.toFixed(1)} dB Q ${f.q.toFixed(2)}`
        ),
    ].join('\n');

export const parseEqText = (text: string): ParsedEq | null => {
    let preamp = 0;
    const filters: TextFilter[] = [];
    for (const line of text.split('\n').map((l) => l.trim())) {
        const pre = line.match(/^Preamp:\s*([+-]?\d+\.?\d*)\s*dB$/i);
        if (pre?.[1]) {
            preamp = parseFloat(pre[1]);
            continue;
        }
        const m = line.match(
            /^Filter\s*\d*:\s*ON\s+(\w+)\s+Fc\s+(\d+)\s+Hz\s+Gain\s*([+-]?\d+\.?\d*)\s*dB(?:\s+Q\s+(\d+\.?\d*))?/i
        );
        if (!m?.[1] || !m[2] || !m[3]) continue;
        filters.push({
            type: TYPE_CODES[m[1].toUpperCase()] ?? 'peaking',
            freq: parseInt(m[2], 10),
            gain: parseFloat(m[3]),
            q: m[4] ? parseFloat(m[4]) : Math.SQRT1_2,
        });
    }
    return filters.length ? { preamp, filters } : null;
};
