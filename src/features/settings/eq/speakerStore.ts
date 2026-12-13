import { create } from 'zustand';
import type { TargetCurve } from '@/engine/audio/autoeq-data';
import type { EqBand } from '@/engine/audio/biquad';
import {
    SPEAKER_CONFIGS,
    createSpeakerChannels,
    type SpeakerChannel,
    type SpeakerChannelId,
    type SpeakerChannels,
    type SpeakerConfig,
} from '@/engine/audio/speaker-eq';
import {
    SPEAKER_ACTIVE_PROFILE,
    loadSpeakerProfiles,
    restoreSpeakerProfile,
    type SpeakerProfile,
} from '@/engine/audio/speaker-profiles';
import { getSetting } from '@/engine/storage/settings';
import { equalizer } from './useEq';

interface SpeakerState {
    config: SpeakerConfig;
    active: SpeakerChannelId;
    channels: SpeakerChannels;
    bandCount: number;
    bassCutoff: number;
    roomLimit: number;
    customTarget: TargetCurve | null;
    status: string;
    loaded: boolean;
    init: () => Promise<void>;
    setConfig: (config: SpeakerConfig) => void;
    selectChannel: (id: SpeakerChannelId) => void;
    patchChannel: (id: SpeakerChannelId, patch: Partial<SpeakerChannel>) => void;
    setBands: (bands: EqBand[]) => void;
    setPreamp: (db: number) => void;
    setOptions: (patch: Partial<Pick<SpeakerState, 'bandCount' | 'bassCutoff' | 'roomLimit'>>) => void;
    setCustomTarget: (target: TargetCurve | null) => void;
    setStatus: (status: string) => void;
    loadProfile: (profile: SpeakerProfile) => void;
    loadChannels: (config: SpeakerConfig, channels: SpeakerChannels) => void;
}

export const applySpeakerChannel = (channel: SpeakerChannel): void => {
    if (!channel.bands.length) return;
    equalizer.applyBands(channel.bands, { skipPreamp: true });
    equalizer.setPreamp(channel.preamp);
};

export const useSpeakerEq = create<SpeakerState>()((set, get) => {
    const applyActive = () => {
        const { channels, active } = get();
        applySpeakerChannel(channels[active]);
    };

    return {
        config: '2.0',
        active: 'FL',
        channels: createSpeakerChannels(),
        bandCount: 10,
        bassCutoff: 40,
        roomLimit: 500,
        customTarget: null,
        status: '',
        loaded: false,

        init: async () => {
            if (get().loaded) return;
            set({ loaded: true });
            const id = getSetting(SPEAKER_ACTIVE_PROFILE);
            if (!id) return;
            const profile = (await loadSpeakerProfiles())[id];
            if (profile) get().loadProfile(profile);
        },

        setConfig: (config) => {
            set({ config, active: SPEAKER_CONFIGS[config][0] });
            applyActive();
        },

        selectChannel: (active) => {
            set({ active });
            applyActive();
        },

        patchChannel: (id, patch) =>
            set((state) => ({ channels: { ...state.channels, [id]: { ...state.channels[id], ...patch } } })),

        setBands: (bands) => {
            get().patchChannel(get().active, { bands });
            equalizer.applyBands(bands, { skipPreamp: true });
        },

        setPreamp: (preamp) => {
            get().patchChannel(get().active, { preamp });
            equalizer.setPreamp(preamp);
        },

        setOptions: (patch) => set(patch),
        setCustomTarget: (customTarget) => set({ customTarget }),
        setStatus: (status) => set({ status }),

        loadProfile: (profile) => {
            const restored = restoreSpeakerProfile(profile, get().channels);
            get().loadChannels(restored.config ?? get().config, restored.channels);
        },

        loadChannels: (config, channels) => {
            set({ config, channels, active: SPEAKER_CONFIGS[config][0] });
            applyActive();
        },
    };
});
