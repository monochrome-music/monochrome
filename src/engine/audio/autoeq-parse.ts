import type { FrequencyPoint } from './biquad';

const pickDelimiter = (line: string): string | RegExp => {
    if (line.includes(';')) return ';';
    if (line.includes(',')) return ',';
    if (line.includes('\t')) return '\t';
    return /\s+/;
};

const columns = (header: string, delimiter: string | RegExp): [number, number] => {
    if (!/[a-zA-Z]/.test(header)) return [0, 1];
    const names = header.split(delimiter).map((h) => h.trim().toLowerCase().replace(/['"]+/g, ''));
    const f = names.findIndex((h) => h.includes('freq') || h === 'f');
    const freqIdx = f > -1 ? f : 0;
    const raw = names.findIndex((h) => h === 'raw');
    if (raw > -1) return [freqIdx, raw];
    const spl = names.findIndex(
        (h) => h.includes('spl') || h.includes('gain') || h.includes('db') || h.includes('mag')
    );
    return [freqIdx, spl > -1 && spl !== freqIdx ? spl : 1];
};

export const parseRawData = (raw: string): FrequencyPoint[] => {
    if (!raw) return [];
    const lines = raw.trim().split('\n');
    const first = lines[0]?.trim() ?? '';
    const delimiter = pickDelimiter(first);
    const [freqIdx, gainIdx] = columns(first, delimiter);
    const points: FrequencyPoint[] = [];
    for (const line of lines) {
        const clean = line.trim();
        if (!clean || !/^[\d\-.]/u.test(clean)) continue;
        const parts = clean.split(delimiter);
        let freqText = parts[freqIdx]?.trim();
        let gainText = parts[gainIdx]?.trim();
        if (freqText === undefined || gainText === undefined) continue;
        if (delimiter !== ',') {
            freqText = freqText.replace(',', '.');
            gainText = gainText.replace(',', '.');
        }
        const freq = parseFloat(freqText);
        const gain = parseFloat(gainText);
        if (!isNaN(freq) && !isNaN(gain)) points.push({ freq, gain });
    }
    return points.sort((a, b) => a.freq - b.freq);
};
