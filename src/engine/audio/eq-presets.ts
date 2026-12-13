interface EqPreset {
    name: string;
    gains: number[];
}

export const generateFrequencies = (bandCount: number, minFreq = 20, maxFreq = 20000): number[] => {
    const min = Math.max(10, minFreq);
    const max = Math.min(96000, maxFreq);
    if (bandCount <= 1) return [Math.round(Math.sqrt(min * max))];
    return Array.from({ length: bandCount }, (_, i) => Math.round(min * Math.pow(max / min, i / (bandCount - 1))));
};

export const frequencyLabel = (freq: number): string => {
    if (freq < 1000) return freq.toString();
    if (freq < 10000) return (freq / 1000).toFixed(freq % 1000 === 0 ? 0 : 1) + 'K';
    return (freq / 1000).toFixed(0) + 'K';
};

const EQ_PRESETS_16: Readonly<Record<string, EqPreset>> = {
    flat: { name: 'Flat', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    bass_boost: { name: 'Bass Boost', gains: [6, 5, 4.5, 4, 3, 2, 1, 0.5, 0, 0, 0, 0, 0, 0, 0, 0] },
    bass_reducer: { name: 'Bass Reducer', gains: [-6, -5, -4, -3, -2, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    treble_boost: { name: 'Treble Boost', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 5.5, 6] },
    treble_reducer: { name: 'Treble Reducer', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, -1, -2, -3, -4, -5, -5.5, -6] },
    vocal_boost: { name: 'Vocal Boost', gains: [-2, -1, 0, 0, 1, 2, 3, 4, 4, 3, 2, 1, 0, 0, -1, -2] },
    loudness: { name: 'Loudness', gains: [5, 4, 3, 1, 0, -1, -1, 0, 0, 1, 2, 3, 4, 4.5, 4, 3] },
    rock: { name: 'Rock', gains: [4, 3.5, 3, 2, -1, -2, -1, 1, 2, 3, 3.5, 4, 4, 3, 2, 1] },
    pop: { name: 'Pop', gains: [-1, 0, 1, 2, 3, 3, 2, 1, 0, 1, 2, 2, 2, 2, 1, 0] },
    classical: { name: 'Classical', gains: [3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 3, 2] },
    jazz: { name: 'Jazz', gains: [3, 2, 1, 1, -1, -1, 0, 1, 2, 2, 2, 2, 2, 2, 2, 2] },
    electronic: { name: 'Electronic', gains: [4, 3.5, 3, 1, 0, -1, 0, 1, 2, 3, 3, 2, 2, 3, 4, 3.5] },
    hip_hop: { name: 'Hip-Hop', gains: [5, 4.5, 4, 3, 1, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2] },
    r_and_b: { name: 'R&B', gains: [3, 5, 4, 2, 1, 0, 1, 1, 1, 1, 2, 2, 2, 1, 1, 1] },
    acoustic: { name: 'Acoustic', gains: [3, 2, 1, 1, 2, 2, 1, 0, 0, 1, 1, 2, 3, 3, 2, 1] },
    podcast: { name: 'Podcast / Speech', gains: [-3, -2, -1, 0, 1, 2, 3, 4, 4, 3, 2, 1, 0, -1, -2, -3] },
};

export const interpolateGains = (gains: readonly number[], targetCount: number): number[] => {
    if (gains.length === targetCount) return [...gains];
    if (targetCount <= 1 || gains.length === 0) return new Array<number>(targetCount).fill(gains[0] ?? 0);
    return Array.from({ length: targetCount }, (_, i) => {
        const position = (i / (targetCount - 1)) * (gains.length - 1);
        const low = Math.floor(position);
        const high = Math.min(Math.ceil(position), gains.length - 1);
        const lowValue = gains[low] ?? 0;
        const highValue = gains[high] ?? 0;
        return Math.round((lowValue + (highValue - lowValue) * (position - low)) * 10) / 10;
    });
};

export const presetsForBandCount = (bandCount: number): Record<string, EqPreset> =>
    Object.fromEntries(
        Object.entries(EQ_PRESETS_16).map(([key, preset]) => [
            key,
            { name: preset.name, gains: interpolateGains(preset.gains, bandCount) },
        ])
    );

export const defaultQ = (bandCount: number): number => 2.5 * Math.sqrt(16 / bandCount);
