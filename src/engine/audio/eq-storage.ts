import { bool, json, num, str } from '@/engine/storage/codecs';
import { defineSetting, getSetting, setSetting, type SettingDef } from '@/engine/storage/settings';
import type { EqBand, EqChannel, FilterKind, FrequencyPoint } from './biquad';
import type { HeadphoneEntry } from './autoeq-importer';
import { defaultQ, generateFrequencies, interpolateGains } from './eq-presets';

export const MIN_BANDS = 3;
export const MAX_BANDS = 32;
const RANGE_LIMIT = 60;
const FREQ_LIMITS = { min: 10, max: 96000 } as const;

export interface FreqRange {
    min: number;
    max: number;
}

interface CustomPreset {
    name: string;
    gains: number[];
    bandCount: number;
    createdAt: number;
    updatedAt?: number;
}

export interface AutoEqProfile {
    id: string;
    name: string;
    headphoneName: string;
    headphoneType: string;
    targetId: string;
    targetLabel: string;
    bandCount: number;
    maxFreq: number;
    sampleRate: number;
    bands: EqBand[];
    gains: number[];
    preamp: number;
    measurementData: FrequencyPoint[];
    targetData: FrequencyPoint[];
    correctedData: FrequencyPoint[];
    createdAt: number;
}

interface LastHeadphone {
    entry: HeadphoneEntry;
    measurementData: FrequencyPoint[];
    savedAt: number;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export const clampBands = (count: number) => clamp(Math.round(count) || 16, MIN_BANDS, MAX_BANDS);
export const clampFreq = (value: number, fallback: number) =>
    clamp(Math.round(value) || fallback, FREQ_LIMITS.min, FREQ_LIMITS.max);
const clampPreamp = (value: number) => clamp(value, -20, 20);
const finiteList = (list: unknown): number[] =>
    Array.isArray(list) ? list.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)) : [];
const list = <T>(key: string) => defineSetting<T[]>({ key, codec: json<T[]>(), fallback: () => [] });
const flag = (key: string) => defineSetting({ key, codec: bool, fallback: false });

export const EQ = {
    enabled: flag('equalizer-enabled'),
    bandCount: defineSetting({ key: 'equalizer-band-count', codec: num, fallback: 16, normalize: clampBands }),
    rangeMin: defineSetting({
        key: 'equalizer-range-min',
        codec: num,
        fallback: -30,
        normalize: (v) => (v >= -RANGE_LIMIT && v < 0 ? Math.round(v) : -30),
    }),
    rangeMax: defineSetting({
        key: 'equalizer-range-max',
        codec: num,
        fallback: 30,
        normalize: (v) => (v > 0 && v <= RANGE_LIMIT ? Math.round(v) : 30),
    }),
    freqMin: defineSetting({ key: 'equalizer-freq-min', codec: num, fallback: 20 }),
    freqMax: defineSetting({ key: 'equalizer-freq-max', codec: num, fallback: 20000 }),
    preamp: defineSetting({ key: 'equalizer-preamp', codec: num, fallback: 0, normalize: clampPreamp }),
    gains: list<number>('equalizer-gains'),
    types: list<FilterKind>('equalizer-band-types'),
    qs: list<number>('equalizer-band-qs'),
    channels: list<EqChannel>('equalizer-band-channels'),
    customFrequencies: list<number>('equalizer-custom-frequencies'),
    preset: defineSetting({ key: 'equalizer-preset', codec: str, fallback: 'flat' }),
    customPresets: defineSetting<Record<string, CustomPreset>>({
        key: 'equalizer-custom-presets',
        codec: json<Record<string, CustomPreset>>(),
        fallback: () => ({}),
    }),
} as const;

export const GRAPHIC_EQ = {
    enabled: flag('graphic-eq-enabled'),
    gains: defineSetting<number[]>({
        key: 'graphic-eq-gains',
        codec: json<number[]>(),
        fallback: () => [],
        normalize: finiteList,
    }),
    preamp: defineSetting({ key: 'graphic-eq-preamp', codec: num, fallback: 0, normalize: clampPreamp }),
    bandCount: defineSetting({ key: 'graphic-eq-band-count', codec: num, fallback: 16, normalize: clampBands }),
    freqRange: defineSetting<FreqRange>({
        key: 'graphic-eq-freq-range',
        codec: json<FreqRange>(),
        fallback: () => ({ min: 25, max: 20000 }),
        normalize: (v) => (Number.isFinite(v?.min) && Number.isFinite(v?.max) ? v : { min: 25, max: 20000 }),
    }),
} as const;

export const AUTOEQ = {
    profiles: defineSetting<Record<string, AutoEqProfile>>({
        key: 'autoeq-saved-profiles',
        codec: json<Record<string, AutoEqProfile>>(),
        fallback: () => ({}),
    }),
    activeProfile: defineSetting({ key: 'autoeq-active-profile', codec: str, fallback: '' }),
    sampleRate: defineSetting({
        key: 'autoeq-sample-rate',
        codec: num,
        fallback: 48000,
        normalize: (v) => ([44100, 48000, 96000].includes(v) ? v : 48000),
    }),
    lastHeadphone: defineSetting<LastHeadphone | null>({
        key: 'autoeq-last-headphone',
        codec: json<LastHeadphone | null>(),
        fallback: null,
        normalize: (v) => (v?.entry && v.measurementData ? v : null),
    }),
} as const;

const readFreqRange = (): FreqRange => {
    const min = getSetting(EQ.freqMin);
    const max = getSetting(EQ.freqMax);
    const validMin = min >= FREQ_LIMITS.min && min < FREQ_LIMITS.max ? Math.round(min) : 20;
    const validMax = max > FREQ_LIMITS.min && max <= FREQ_LIMITS.max && max > validMin ? Math.round(max) : 20000;
    return { min: validMin, max: validMax };
};

const readSized = <T>(values: readonly T[], count: number, fallback: T): T[] =>
    values.length === count ? [...values] : new Array<T>(count).fill(fallback);

const readGains = (count: number): number[] => {
    const gains = getSetting(EQ.gains);
    if (gains.length === count) return gains;
    return gains.length ? interpolateGains(gains, count) : new Array<number>(count).fill(0);
};

const readQs = (count: number): number[] | null => {
    const qs = getSetting(EQ.qs);
    if (qs.length === count) return qs;
    return qs.length >= MIN_BANDS ? interpolateGains(qs, count) : null;
};

export const writeBandList = <T>(def: SettingDef<T[]>, values: T[]): void => {
    if (values.length >= MIN_BANDS && values.length <= MAX_BANDS) setSetting(def, values);
};

const sanitizeName = (name: string) =>
    name
        .trim()
        .substring(0, 50)
        .replace(/[^\w\s-]/g, '');

export const saveCustomPreset = (name: string, gains: readonly number[]): string | null => {
    const clean = sanitizeName(name);
    if (!clean || gains.length < MIN_BANDS || gains.length > MAX_BANDS) return null;
    const id = `custom_${Date.now()}`;
    const rounded = gains.map((g) => Math.round(g * 10) / 10);
    const preset: CustomPreset = { name: clean, gains: rounded, bandCount: gains.length, createdAt: Date.now() };
    setSetting(EQ.customPresets, { ...getSetting(EQ.customPresets), [id]: preset });
    return id;
};

export const deleteCustomPreset = (id: string): boolean => {
    const presets = { ...getSetting(EQ.customPresets) };
    if (!presets[id]) return false;
    delete presets[id];
    setSetting(EQ.customPresets, presets);
    return true;
};

export const saveAutoEqProfile = (profile: Omit<AutoEqProfile, 'id'> & { id?: string }): string => {
    const id = profile.id || `autoeq_${Date.now()}`;
    setSetting(AUTOEQ.profiles, { ...getSetting(AUTOEQ.profiles), [id]: { ...profile, id } });
    return id;
};

export const deleteAutoEqProfile = (id: string): boolean => {
    const profiles = { ...getSetting(AUTOEQ.profiles) };
    if (!profiles[id]) return false;
    delete profiles[id];
    setSetting(AUTOEQ.profiles, profiles);
    if (getSetting(AUTOEQ.activeProfile) === id) setSetting(AUTOEQ.activeProfile, '');
    return true;
};

export interface EqSnapshot {
    enabled: boolean;
    bandCount: number;
    freqRange: FreqRange;
    gainRange: FreqRange;
    frequencies: number[];
    gains: number[];
    types: FilterKind[];
    qs: number[];
    channels: EqChannel[];
    preamp: number;
    preset: string;
}

export const loadEqSnapshot = (): EqSnapshot => {
    const bandCount = getSetting(EQ.bandCount);
    const freqRange = readFreqRange();
    const custom = getSetting(EQ.customFrequencies);
    const qs = readQs(bandCount);
    return {
        enabled: getSetting(EQ.enabled),
        bandCount,
        freqRange,
        gainRange: { min: getSetting(EQ.rangeMin), max: getSetting(EQ.rangeMax) },
        frequencies:
            custom.length === bandCount ? custom : generateFrequencies(bandCount, freqRange.min, freqRange.max),
        gains: readGains(bandCount),
        types: readSized(getSetting(EQ.types), bandCount, 'peaking'),
        qs: qs?.map((q) => (q > 0 ? q : defaultQ(bandCount))) ?? new Array<number>(bandCount).fill(defaultQ(bandCount)),
        channels: readSized(getSetting(EQ.channels), bandCount, 'stereo'),
        preamp: getSetting(EQ.preamp),
        preset: getSetting(EQ.preset),
    };
};
