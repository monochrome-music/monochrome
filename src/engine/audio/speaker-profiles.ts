import { str } from '@/engine/storage/codecs';
import { getOne, putOne } from '@/engine/storage/idb';
import { defineSetting } from '@/engine/storage/settings';
import type { EqBand, FrequencyPoint } from './biquad';
import {
    SPEAKER_CONFIGS,
    SPEAKER_CHANNEL_LABELS,
    DEFAULT_SPEAKER_TARGET,
    isSpeakerConfig,
    type SpeakerChannelId,
    type SpeakerChannels,
    type SpeakerConfig,
} from './speaker-eq';

const PROFILES_KEY = 'speaker-eq-profiles';

export const SPEAKER_ACTIVE_PROFILE = defineSetting({ key: 'speaker-eq-active-profile', codec: str, fallback: '' });

interface SpeakerProfileChannel {
    id: SpeakerChannelId;
    label: string;
    targetId: string;
    preamp: number;
    bands: EqBand[];
    measurement: FrequencyPoint[] | null;
}

export interface SpeakerProfile {
    name: string;
    config: SpeakerConfig;
    channels: SpeakerProfileChannel[];
    createdAt: number;
}

export type SpeakerProfiles = Record<string, SpeakerProfile>;

const migrateLegacy = async (): Promise<void> => {
    const legacy = localStorage.getItem(PROFILES_KEY);
    if (legacy === null) return;
    try {
        const parsed = JSON.parse(legacy) as SpeakerProfiles | null;
        if (parsed && Object.keys(parsed).length) await putOne('settings', parsed, PROFILES_KEY);
    } finally {
        localStorage.removeItem(PROFILES_KEY);
    }
};

export const loadSpeakerProfiles = async (): Promise<SpeakerProfiles> => {
    await migrateLegacy().catch(() => undefined);
    return (await getOne<SpeakerProfiles>('settings', PROFILES_KEY).catch(() => undefined)) ?? {};
};

export const saveSpeakerProfiles = (profiles: SpeakerProfiles): Promise<void> =>
    putOne('settings', profiles, PROFILES_KEY);

export const createSpeakerProfile = (
    name: string,
    config: SpeakerConfig,
    channels: SpeakerChannels
): SpeakerProfile => ({
    name,
    config,
    createdAt: Date.now(),
    channels: SPEAKER_CONFIGS[config].map((id) => ({
        id,
        label: SPEAKER_CHANNEL_LABELS[id],
        targetId: channels[id].targetId,
        preamp: channels[id].preamp,
        bands: channels[id].bands.map((band) => ({ ...band })),
        measurement: channels[id].measurement,
    })),
});

export const restoreSpeakerProfile = (
    profile: SpeakerProfile,
    channels: SpeakerChannels
): { config: SpeakerConfig | null; channels: SpeakerChannels } => {
    const next = { ...channels };
    for (const saved of profile.channels ?? []) {
        const current = next[saved.id];
        if (!current) continue;
        next[saved.id] = {
            measurement: saved.measurement ?? null,
            targetId: saved.targetId || DEFAULT_SPEAKER_TARGET,
            preamp: saved.preamp || 0,
            bands: saved.bands ? saved.bands.map((band) => ({ ...band })) : current.bands,
        };
    }
    return { config: isSpeakerConfig(profile.config) ? profile.config : null, channels: next };
};
