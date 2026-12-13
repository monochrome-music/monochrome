import { VISUALIZER_PRESETS } from '@/engine/visualizers';
import { percent, seconds, wholePercent } from '../format';
import { FontRows } from '../panels/fonts/FontRows';
import { ThemePicker } from '../panels/ThemePicker';
import { ButterchurnPresetRow } from '../panels/ButterchurnPresetRow';
import { VisualizerToggle } from '../panels/VisualizerToggle';
import type { Condition, SettingsTab } from '../types';

const visualizerOn: Condition = { setting: 'visualizer', equals: true };
const butterchurn: Condition[] = [visualizerOn, { setting: 'visualizerPreset', equals: 'butterchurn' }];

export const appearanceTab: SettingsTab = {
    id: 'appearance',
    label: 'Appearance',
    groups: [
        {
            title: 'Theme',
            items: [
                { kind: 'custom', label: 'Theme', keywords: 'color dark light palette custom', Component: ThemePicker },
            ],
        },
        {
            title: 'Typography',
            items: [
                {
                    kind: 'custom',
                    label: 'Font',
                    description: 'Choose from presets, Google Fonts, URLs, or upload your own',
                    keywords: 'typeface family google upload',
                    Component: FontRows,
                },
                {
                    kind: 'slider',
                    setting: 'fontSize',
                    label: 'Font Size',
                    description: 'Base font size (50–200%)',
                    min: 50,
                    max: 200,
                    step: 5,
                    format: wholePercent,
                    resettable: true,
                },
            ],
        },
        {
            title: 'Effects',
            items: [
                {
                    kind: 'toggle',
                    setting: 'dynamicColor',
                    label: 'Dynamic Colors',
                    description: 'Match the accent color to the current album art',
                },
                {
                    kind: 'toggle',
                    setting: 'albumBackground',
                    label: 'Album Cover Background',
                    description: 'Use a blurred album cover as the album page background',
                },
                {
                    kind: 'toggle',
                    setting: 'waveformSeekbar',
                    label: 'Waveform Seekbar',
                    description: 'Show the track waveform in the progress bar (experimental)',
                },
                {
                    kind: 'toggle',
                    setting: 'disableBlur',
                    label: 'Disable Blur Effects',
                    description: 'Turn off blur effects throughout the app',
                },
            ],
        },
        {
            title: 'Fullscreen Player',
            items: [
                {
                    kind: 'select',
                    setting: 'fullscreenCoverClickAction',
                    label: 'Cover Click Action',
                    description: 'What happens when you click the cover in fullscreen',
                    options: [
                        { value: 'exit', label: 'Exit fullscreen' },
                        { value: 'hide-ui', label: 'Hide UI' },
                        { value: 'pause-resume', label: 'Pause/resume' },
                        { value: 'next', label: 'Next track' },
                        { value: 'previous', label: 'Previous track' },
                        { value: 'nothing', label: 'Do nothing' },
                    ],
                },
                {
                    kind: 'toggle',
                    setting: 'fullscreenCoverNoRound',
                    label: 'Square Album Cover',
                    description: "Don't round the album cover in fullscreen",
                },
                {
                    kind: 'toggle',
                    setting: 'cdAlbumCover',
                    label: 'CD Album Cover',
                    description: 'Spin the album cover like a CD in fullscreen',
                },
            ],
        },
        {
            title: 'Visualizer',
            items: [
                {
                    kind: 'custom',
                    label: 'Fullscreen Visualizer',
                    description: 'Show the visualizer in fullscreen',
                    Component: VisualizerToggle,
                },
                {
                    kind: 'select',
                    setting: 'visualizerPreset',
                    label: 'Visualizer Style',
                    description: 'Visualization style',
                    showWhen: [visualizerOn],
                    options: VISUALIZER_PRESETS.map((preset) => ({ value: preset.key, label: preset.label })),
                },
                {
                    kind: 'select',
                    setting: 'visualizerMode',
                    label: 'Visualizer Mode',
                    description: 'How the visualizer is drawn in fullscreen',
                    showWhen: [visualizerOn],
                    options: [
                        { value: 'solid', label: 'Solid Background' },
                        { value: 'blended', label: 'Blended on Cover Art' },
                    ],
                },
                {
                    kind: 'toggle',
                    setting: 'visualizerSmartIntensity',
                    label: 'Smart Intensity',
                    description: "Adjust intensity to the song's energy",
                    showWhen: [visualizerOn],
                },
                {
                    kind: 'slider',
                    setting: 'visualizerSensitivity',
                    label: 'Visualizer Sensitivity',
                    description: 'Intensity of visualizer effects.',
                    min: 0.1,
                    max: 2,
                    step: 0.1,
                    format: percent,
                    showWhen: [visualizerOn],
                    disableWhen: [{ setting: 'visualizerSmartIntensity', equals: true }],
                },
                {
                    kind: 'slider',
                    setting: 'visualizerDimAmount',
                    label: 'Visualizer Brightness',
                    description: 'Lower this if the visualizer is too bright',
                    min: 0.1,
                    max: 1,
                    step: 0.05,
                    format: percent,
                    showWhen: [visualizerOn],
                },
                {
                    kind: 'toggle',
                    setting: 'butterchurnCycle',
                    label: 'Cycle Presets',
                    description: 'Change presets automatically',
                    showWhen: butterchurn,
                },
                {
                    kind: 'custom',
                    label: 'Butterchurn Preset',
                    description: 'Select a specific preset',
                    showWhen: butterchurn,
                    Component: ButterchurnPresetRow,
                },
                {
                    kind: 'slider',
                    setting: 'butterchurnCycleDuration',
                    label: 'Cycle Duration',
                    description: 'Seconds between preset changes',
                    min: 5,
                    max: 300,
                    step: 5,
                    format: seconds,
                    showWhen: [...butterchurn, { setting: 'butterchurnCycle', equals: true }],
                },
                {
                    kind: 'toggle',
                    setting: 'butterchurnRandomize',
                    label: 'Randomize Presets',
                    description: 'Pick the next preset at random',
                    showWhen: [...butterchurn, { setting: 'butterchurnCycle', equals: true }],
                },
            ],
        },
    ],
};
