import { VISUALIZER_PRESETS, type VisualizerPresetKey } from '@/engine/visualizers';
import type { MessageKey } from '@/i18n/keys';
import { percent, seconds, wholePercent } from '../format';
import { FontRows } from '../panels/fonts/FontRows';
import { ThemePicker } from '../panels/ThemePicker';
import { ButterchurnPresetRow } from '../panels/ButterchurnPresetRow';
import { VisualizerToggle } from '../panels/VisualizerToggle';
import { literal } from '../label';
import type { Condition, SettingsTab } from '../types';

const PRESET_LABELS: Partial<Record<VisualizerPresetKey, MessageKey>> = {
    lcd: 'settings.appearance.visualizerPreset.options.lcd',
    particles: 'settings.appearance.visualizerPreset.options.particles',
};

const visualizerOn: Condition = { setting: 'visualizer', equals: true };
const butterchurn: Condition[] = [visualizerOn, { setting: 'visualizerPreset', equals: 'butterchurn' }];

export const appearanceTab: SettingsTab = {
    id: 'appearance',
    label: 'settings.tabs.appearance',
    groups: [
        {
            title: 'settings.appearance.groups.theme',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.appearance.theme.label',
                    keywords: 'settings.appearance.theme.keywords',
                    Component: ThemePicker,
                },
            ],
        },
        {
            title: 'settings.appearance.groups.typography',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.appearance.font.label',
                    description: 'settings.appearance.font.description',
                    keywords: 'settings.appearance.font.keywords',
                    Component: FontRows,
                },
                {
                    kind: 'slider',
                    setting: 'fontSize',
                    label: 'settings.appearance.fontSize.label',
                    description: 'settings.appearance.fontSize.description',
                    min: 50,
                    max: 200,
                    step: 5,
                    format: wholePercent,
                    resettable: true,
                },
            ],
        },
        {
            title: 'settings.appearance.groups.effects',
            items: [
                {
                    kind: 'toggle',
                    setting: 'dynamicColor',
                    label: 'settings.appearance.dynamicColor.label',
                    description: 'settings.appearance.dynamicColor.description',
                },
                {
                    kind: 'toggle',
                    setting: 'albumBackground',
                    label: 'settings.appearance.albumBackground.label',
                    description: 'settings.appearance.albumBackground.description',
                },
                {
                    kind: 'toggle',
                    setting: 'waveformSeekbar',
                    label: 'settings.appearance.waveformSeekbar.label',
                    description: 'settings.appearance.waveformSeekbar.description',
                },
                {
                    kind: 'toggle',
                    setting: 'disableBlur',
                    label: 'settings.appearance.disableBlur.label',
                    description: 'settings.appearance.disableBlur.description',
                },
            ],
        },
        {
            title: 'settings.appearance.groups.fullscreenPlayer',
            items: [
                {
                    kind: 'select',
                    setting: 'fullscreenCoverClickAction',
                    label: 'settings.appearance.fullscreenCoverClickAction.label',
                    description: 'settings.appearance.fullscreenCoverClickAction.description',
                    options: [
                        { value: 'exit', label: 'settings.appearance.fullscreenCoverClickAction.options.exit' },
                        { value: 'hide-ui', label: 'settings.appearance.fullscreenCoverClickAction.options.hideUi' },
                        {
                            value: 'pause-resume',
                            label: 'settings.appearance.fullscreenCoverClickAction.options.pauseResume',
                        },
                        { value: 'next', label: 'settings.appearance.fullscreenCoverClickAction.options.next' },
                        { value: 'previous', label: 'settings.appearance.fullscreenCoverClickAction.options.previous' },
                        { value: 'nothing', label: 'settings.appearance.fullscreenCoverClickAction.options.nothing' },
                    ],
                },
                {
                    kind: 'toggle',
                    setting: 'fullscreenCoverNoRound',
                    label: 'settings.appearance.fullscreenCoverNoRound.label',
                    description: 'settings.appearance.fullscreenCoverNoRound.description',
                },
                {
                    kind: 'toggle',
                    setting: 'cdAlbumCover',
                    label: 'settings.appearance.cdAlbumCover.label',
                    description: 'settings.appearance.cdAlbumCover.description',
                },
            ],
        },
        {
            title: 'settings.appearance.groups.visualizer',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.appearance.visualizer.label',
                    description: 'settings.appearance.visualizer.description',
                    Component: VisualizerToggle,
                },
                {
                    kind: 'select',
                    setting: 'visualizerPreset',
                    label: 'settings.appearance.visualizerPreset.label',
                    description: 'settings.appearance.visualizerPreset.description',
                    showWhen: [visualizerOn],
                    options: VISUALIZER_PRESETS.map((preset) => ({
                        value: preset.key,
                        label: PRESET_LABELS[preset.key] ?? literal(preset.label),
                    })),
                },
                {
                    kind: 'select',
                    setting: 'visualizerMode',
                    label: 'settings.appearance.visualizerMode.label',
                    description: 'settings.appearance.visualizerMode.description',
                    showWhen: [visualizerOn],
                    options: [
                        { value: 'solid', label: 'settings.appearance.visualizerMode.options.solid' },
                        { value: 'blended', label: 'settings.appearance.visualizerMode.options.blended' },
                    ],
                },
                {
                    kind: 'toggle',
                    setting: 'visualizerSmartIntensity',
                    label: 'settings.appearance.visualizerSmartIntensity.label',
                    description: 'settings.appearance.visualizerSmartIntensity.description',
                    showWhen: [visualizerOn],
                },
                {
                    kind: 'slider',
                    setting: 'visualizerSensitivity',
                    label: 'settings.appearance.visualizerSensitivity.label',
                    description: 'settings.appearance.visualizerSensitivity.description',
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
                    label: 'settings.appearance.visualizerDimAmount.label',
                    description: 'settings.appearance.visualizerDimAmount.description',
                    min: 0.1,
                    max: 1,
                    step: 0.05,
                    format: percent,
                    showWhen: [visualizerOn],
                },
                {
                    kind: 'toggle',
                    setting: 'butterchurnCycle',
                    label: 'settings.appearance.butterchurnCycle.label',
                    description: 'settings.appearance.butterchurnCycle.description',
                    showWhen: butterchurn,
                },
                {
                    kind: 'custom',
                    label: 'settings.appearance.butterchurnPreset.label',
                    description: 'settings.appearance.butterchurnPreset.description',
                    showWhen: butterchurn,
                    Component: ButterchurnPresetRow,
                },
                {
                    kind: 'slider',
                    setting: 'butterchurnCycleDuration',
                    label: 'settings.appearance.butterchurnCycleDuration.label',
                    description: 'settings.appearance.butterchurnCycleDuration.description',
                    min: 5,
                    max: 300,
                    step: 5,
                    format: seconds,
                    showWhen: [...butterchurn, { setting: 'butterchurnCycle', equals: true }],
                },
                {
                    kind: 'toggle',
                    setting: 'butterchurnRandomize',
                    label: 'settings.appearance.butterchurnRandomize.label',
                    description: 'settings.appearance.butterchurnRandomize.description',
                    showWhen: [...butterchurn, { setting: 'butterchurnCycle', equals: true }],
                },
            ],
        },
    ],
};
