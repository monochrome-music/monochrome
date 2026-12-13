export type FilterKind = 'peaking' | 'lowshelf' | 'highshelf';

interface ResponseBand {
    type: FilterKind;
    freq: number;
    gain: number;
    q: number;
    enabled: boolean;
}

const coefficients = (band: ResponseBand, sampleRate: number): number[] => {
    const w = (2 * Math.PI * band.freq) / sampleRate;
    const s = Math.sin(w) / (2 * band.q);
    const A = Math.pow(10, band.gain / 40);
    const c = Math.cos(w);
    if (band.type === 'peaking') return [1 + s * A, -2 * c, 1 - s * A, 1 + s / A, -2 * c, 1 - s / A];
    const sq = 2 * Math.sqrt(A) * s;
    if (band.type === 'lowshelf') {
        return [
            A * (A + 1 - (A - 1) * c + sq),
            2 * A * (A - 1 - (A + 1) * c),
            A * (A + 1 - (A - 1) * c - sq),
            A + 1 + (A - 1) * c + sq,
            -2 * (A - 1 + (A + 1) * c),
            A + 1 + (A - 1) * c - sq,
        ];
    }
    return [
        A * (A + 1 + (A - 1) * c + sq),
        -2 * A * (A - 1 + (A + 1) * c),
        A * (A + 1 + (A - 1) * c - sq),
        A + 1 - (A - 1) * c + sq,
        2 * (A - 1 - (A + 1) * c),
        A + 1 - (A - 1) * c - sq,
    ];
};

export const biquadResponseDb = (freq: number, band: ResponseBand, sampleRate: number): number => {
    if (!band.enabled) return 0;
    const [b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0] = coefficients(band, sampleRate);
    const nb0 = b0 / a0;
    const nb1 = b1 / a0;
    const nb2 = b2 / a0;
    const na1 = a1 / a0;
    const na2 = a2 / a0;
    const p = (2 * Math.PI * freq) / sampleRate;
    const cp = Math.cos(p);
    const c2p = Math.cos(2 * p);
    const num = nb0 * nb0 + nb1 * nb1 + nb2 * nb2 + 2 * (nb0 * nb1 + nb1 * nb2) * cp + 2 * nb0 * nb2 * c2p;
    const den = 1 + na1 * na1 + na2 * na2 + 2 * (na1 + na1 * na2) * cp + 2 * na2 * c2p;
    return 10 * Math.log10(num / den);
};

export const peakResponseDb = (bands: readonly ResponseBand[], sampleRate: number): number => {
    let peak = 0;
    for (let f = 20; f <= 20000; f *= Math.pow(2, 1 / 24)) {
        const sum = bands.reduce((total, band) => total + biquadResponseDb(f, band, sampleRate), 0);
        if (sum > peak) peak = sum;
    }
    return peak;
};

export type EqChannel = 'stereo' | 'mid' | 'side';

export interface EqBand extends ResponseBand {
    id: number;
    channel: EqChannel;
}

export interface FrequencyPoint {
    freq: number;
    gain: number;
}
