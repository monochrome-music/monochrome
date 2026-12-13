type ReplayGainMode = 'off' | 'track' | 'album';

type GainValue = number | string | null | undefined;

export interface ReplayGainValues {
    trackReplayGain?: GainValue;
    albumReplayGain?: GainValue;
    programLoudnessLufs?: GainValue;
    trackPeakAmplitude?: GainValue;
    albumPeakAmplitude?: GainValue;
}

interface ReplayGainOptions {
    mode?: ReplayGainMode;
    preampDb?: GainValue;
}

const finite = (value: GainValue): number | null => {
    if (typeof value === 'string' && value.trim() === '') return null;
    const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number.parseFloat(value) : NaN;
    return Number.isFinite(parsed) ? parsed : null;
};

const positivePeak = (value: number | null): number => (value !== null && value > 0 ? value : 1);

export const getReplayGainScale = (
    values: ReplayGainValues | null = null,
    { mode = 'off', preampDb = 0 }: ReplayGainOptions = {}
): number => {
    if (mode === 'off' || !values) return 1;
    const trackGain = finite(values.trackReplayGain);
    const albumGain = finite(values.albumReplayGain);
    const loudness = finite(values.programLoudnessLufs);
    const trackPeak = finite(values.trackPeakAmplitude);
    const albumPeak = finite(values.albumPeakAmplitude);
    let gainDb: number;
    let peak: number;
    if (mode === 'album' && albumGain !== null && albumGain !== 0) {
        gainDb = albumGain;
        peak = positivePeak(albumPeak);
    } else if (trackGain !== null && trackGain !== 0) {
        gainDb = trackGain;
        peak = positivePeak(trackPeak);
    } else if (loudness !== null) {
        gainDb = -18 - loudness;
        peak = positivePeak(trackPeak);
    } else {
        gainDb = trackGain ?? 0;
        peak = positivePeak(trackPeak);
    }
    gainDb += finite(preampDb) ?? 0;
    const scale = Math.pow(10, gainDb / 20);
    return scale * peak > 1 ? 1 / peak : scale;
};
