import { BinauralPanel } from '../panels/BinauralPanel';
import { CrossfadeDurationRow } from '../panels/CrossfadeDurationRow';
import { DeviceNameRow, DeviceSyncRow } from '../panels/DeviceSyncRows';
import { PlaybackSpeedRow } from '../panels/PlaybackSpeedRow';
import { StreamingQualityRow } from '../panels/StreamingQualityRow';
import { EqStudio } from '../eq/EqStudio';
import type { SettingsTab } from '../types';

export const audioTab: SettingsTab = {
    id: 'audio',
    label: 'Audio',
    groups: [
        {
            title: 'Playback',
            items: [
                {
                    kind: 'custom',
                    label: 'Sync Across Devices',
                    description:
                        'Mirror playback between your signed-in devices and switch where music plays. Turn off to play different songs on each device.',
                    keywords: 'connect devices remote transfer',
                    Component: DeviceSyncRow,
                },
                {
                    kind: 'custom',
                    label: 'Device Name',
                    description: 'How this device shows up on your other devices',
                    keywords: 'connect devices',
                    Component: DeviceNameRow,
                },
                {
                    kind: 'custom',
                    label: 'Streaming Quality',
                    description: 'Default quality for streams',
                    keywords: 'lossless high low',
                    Component: StreamingQualityRow,
                },
                {
                    kind: 'toggle',
                    setting: 'crossfade',
                    label: 'Crossfade',
                    description: 'Overlap the end and start of tracks',
                },
                {
                    kind: 'custom',
                    label: 'Crossfade Duration',
                    description: 'How long tracks overlap',
                    Component: CrossfadeDurationRow,
                },
                {
                    kind: 'toggle',
                    setting: 'silenceRemoval',
                    label: 'Remove Silence',
                    description: 'Skip leading and trailing silence',
                },
                {
                    kind: 'custom',
                    label: 'Playback Speed',
                    description: 'Playback rate (0.01x–100x)',
                    Component: PlaybackSpeedRow,
                },
                {
                    kind: 'toggle',
                    setting: 'preservePitch',
                    label: 'Preserve Pitch',
                    description: 'Keep the original pitch when changing speed',
                },
            ],
        },
        {
            title: 'Volume',
            items: [
                {
                    kind: 'select',
                    setting: 'replayGainMode',
                    label: 'ReplayGain Mode',
                    description: 'Normalize volume across tracks',
                    options: [
                        { value: 'off', label: 'Off' },
                        { value: 'track', label: 'Track' },
                        { value: 'album', label: 'Album' },
                    ],
                },
                {
                    kind: 'number',
                    setting: 'replayGainPreamp',
                    label: 'ReplayGain Pre-Amp',
                    description: 'Extra gain in dB',
                    step: 0.5,
                    unit: 'dB',
                },
                {
                    kind: 'toggle',
                    setting: 'exponentialVolume',
                    label: 'Exponential Volume',
                    description: 'Finer control at low volume',
                },
                {
                    kind: 'toggle',
                    setting: 'monoAudio',
                    label: 'Mono Audio',
                    description: 'Combine left and right channels',
                },
            ],
        },
        {
            title: 'Spatial Audio',
            items: [
                {
                    kind: 'custom',
                    label: 'Binaural / Spatial DSP',
                    description: 'HRTF rendering for 3D audio, crossfeed for stereo',
                    keywords: 'crossfeed hrtf stereo width headphones',
                    Component: BinauralPanel,
                },
            ],
        },
        {
            title: 'Equalizer',
            items: [
                {
                    kind: 'custom',
                    label: 'EQ Studio',
                    description: 'Graphic, parametric and AutoEQ',
                    keywords: 'equalizer eq preset band preamp headphone autoeq parametric legacy',
                    Component: EqStudio,
                },
            ],
        },
    ],
};
