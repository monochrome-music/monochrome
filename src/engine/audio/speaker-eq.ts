import { i18n } from '@/i18n';
import type { MessageKey } from '@/i18n/keys';
import { runAutoEq } from './autoeq-engine';
import { biquadResponseDb, type EqBand, type FilterKind, type FrequencyPoint } from './biquad';

export const SPEAKER_CONFIGS = {
    '2.0': ['FL', 'FR'],
    '5.1': ['FL', 'FR', 'C', 'LFE', 'SL', 'SR'],
    '7.1': ['FL', 'FR', 'C', 'LFE', 'SL', 'SR', 'SBL', 'SBR'],
} as const;

export type SpeakerConfig = keyof typeof SPEAKER_CONFIGS;
export type SpeakerChannelId = (typeof SPEAKER_CONFIGS)['7.1'][number];

const SPEAKER_CHANNEL_KEYS: Record<SpeakerChannelId, MessageKey> = {
    FL: 'engine.speakers.frontLeft',
    FR: 'engine.speakers.frontRight',
    C: 'engine.speakers.center',
    LFE: 'engine.speakers.sub',
    SL: 'engine.speakers.surroundLeft',
    SR: 'engine.speakers.surroundRight',
    SBL: 'engine.speakers.backLeft',
    SBR: 'engine.speakers.backRight',
};

export const speakerChannelLabel = (id: SpeakerChannelId): string => i18n.t(SPEAKER_CHANNEL_KEYS[id]);

export const SPEAKER_CHANNEL_LABELS = Object.defineProperties(
    {},
    Object.fromEntries(
        (Object.keys(SPEAKER_CHANNEL_KEYS) as SpeakerChannelId[]).map((id) => [
            id,
            { enumerable: true, get: () => speakerChannelLabel(id) },
        ])
    )
) as Readonly<Record<SpeakerChannelId, string>>;

export const DEFAULT_SPEAKER_TARGET = 'harman_room';

export interface SpeakerChannel {
    measurement: FrequencyPoint[] | null;
    targetId: string;
    bands: EqBand[];
    preamp: number;
}

export type SpeakerChannels = Record<SpeakerChannelId, SpeakerChannel>;

interface SpeakerAutoEqOptions {
    bandCount: number;
    bassCutoff: number;
    roomLimit: number;
    sampleRate: number;
}

export const SPEAKER_SAMPLE_RATE = 48000;
const SPEAKER_MAX_Q = 3;
const ALL_CHANNELS = SPEAKER_CONFIGS['7.1'];

export const isSpeakerConfig = (value: unknown): value is SpeakerConfig =>
    typeof value === 'string' && value in SPEAKER_CONFIGS;

const isChannelId = (value: unknown): value is SpeakerChannelId =>
    typeof value === 'string' && value in SPEAKER_CHANNEL_LABELS;

const defaultBands = (): EqBand[] =>
    Array.from({ length: 10 }, (_, id) => ({
        id,
        type: 'peaking',
        freq: Math.round(100 * Math.pow(2, id)),
        gain: 0,
        q: 1.41,
        enabled: true,
        channel: 'stereo',
    }));

export const createSpeakerChannels = (): SpeakerChannels =>
    Object.fromEntries(
        ALL_CHANNELS.map((id) => [
            id,
            { measurement: null, targetId: DEFAULT_SPEAKER_TARGET, bands: defaultBands(), preamp: 0 },
        ])
    ) as SpeakerChannels;

export const autoPreamp = (bands: readonly EqBand[], sampleRate: number): number => {
    let peak = 0;
    for (let f = 20; f <= 20000; f *= 1.1) {
        peak = Math.max(
            peak,
            bands.reduce((sum, band) => sum + biquadResponseDb(f, band, sampleRate), 0)
        );
    }
    return peak > 0 ? parseFloat((-peak - 0.1).toFixed(1)) : 0;
};

export const runSpeakerAutoEq = (
    measurement: readonly FrequencyPoint[],
    target: readonly FrequencyPoint[],
    { bandCount, bassCutoff, roomLimit, sampleRate }: SpeakerAutoEqOptions
): { bands: EqBand[]; preamp: number } => {
    const bands = runAutoEq(measurement, target, bandCount, {
        minFreq: bassCutoff,
        maxFreq: roomLimit,
        maxQ: SPEAKER_MAX_Q,
        sampleRate,
    });
    return { bands, preamp: autoPreamp(bands, sampleRate) };
};

interface ExportedFilter {
    type: FilterKind;
    freq: number;
    gain: number;
    q: number;
}

interface ExportedChannel {
    id: SpeakerChannelId;
    label: string;
    preamp: number;
    filters: ExportedFilter[];
}

interface SpeakerExport {
    config: SpeakerConfig;
    channels: ExportedChannel[];
}

export const exportSpeakerEq = (config: SpeakerConfig, channels: SpeakerChannels): SpeakerExport => ({
    config,
    channels: SPEAKER_CONFIGS[config].map((id) => ({
        id,
        label: SPEAKER_CHANNEL_LABELS[id],
        preamp: channels[id].preamp,
        filters: channels[id].bands
            .filter((band) => band.enabled)
            .map(({ type, freq, gain, q }) => ({ type, freq, gain, q })),
    })),
});

const FILTER_KINDS: readonly FilterKind[] = ['peaking', 'lowshelf', 'highshelf'];

const toBand = (raw: unknown, id: number): EqBand | null => {
    if (!raw || typeof raw !== 'object') return null;
    const { type, freq, gain, q } = raw as Record<string, unknown>;
    if (typeof freq !== 'number' || typeof gain !== 'number' || typeof q !== 'number') return null;
    const kind = FILTER_KINDS.find((candidate) => candidate === type) ?? 'peaking';
    return { id, type: kind, freq, gain, q, enabled: true, channel: 'stereo' };
};

export const importSpeakerEq = (
    text: string,
    channels: SpeakerChannels
): { config: SpeakerConfig; channels: SpeakerChannels; loaded: number } => {
    const data = JSON.parse(text) as { config?: unknown; channels?: unknown };
    if (!isSpeakerConfig(data.config) || !Array.isArray(data.channels)) throw new Error('Invalid JSON format');
    const next = { ...channels };
    for (const raw of data.channels as unknown[]) {
        const entry = raw as { id?: unknown; preamp?: unknown; filters?: unknown };
        if (!isChannelId(entry.id) || !Array.isArray(entry.filters)) continue;
        next[entry.id] = {
            ...next[entry.id],
            preamp: typeof entry.preamp === 'number' ? entry.preamp : 0,
            bands: (entry.filters as unknown[]).map(toBand).filter((band): band is EqBand => band !== null),
        };
    }
    return { config: data.config, channels: next, loaded: data.channels.length };
};
