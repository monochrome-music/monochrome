import { getAutomixSupport } from '@/engine/automix/core';
import { nativeOutput } from '@/engine/playback/native';
import { BinauralPanel } from '../panels/BinauralPanel';
import { CrossfadeDurationRow } from '../panels/CrossfadeDurationRow';
import { DeviceNameRow, DeviceSyncRow } from '../panels/DeviceSyncRows';
import { ExclusiveModeRow } from '../panels/ExclusiveModeRow';
import { PlaybackSpeedRow } from '../panels/PlaybackSpeedRow';
import { StreamingQualityRow } from '../panels/StreamingQualityRow';
import { EqStudio } from '../eq/EqStudio';
import type { SettingItem, SettingsTab } from '../types';

const exclusiveItems: readonly SettingItem[] = nativeOutput.supported
    ? [
          {
              kind: 'custom',
              label: 'settings.audio.exclusiveMode.label',
              description: 'settings.audio.exclusiveMode.description',
              keywords: 'settings.audio.exclusiveMode.keywords',
              Component: ExclusiveModeRow,
          },
      ]
    : [];

const automixItems: readonly SettingItem[] = getAutomixSupport().supported
    ? [
          {
              kind: 'toggle',
              setting: 'automix',
              exclusiveLock: true,
              label: 'settings.audio.automix.label',
              description: 'settings.audio.automix.description',
              keywords: 'settings.audio.automix.keywords',
          },
          {
              kind: 'select',
              setting: 'automixStyle',
              exclusiveLock: true,
              label: 'settings.audio.automixStyle.label',
              description: 'settings.audio.automixStyle.description',
              showWhen: [{ setting: 'automix', equals: true }],
              options: [
                  { value: 'auto', label: 'settings.audio.automixStyle.options.auto' },
                  { value: 'smooth', label: 'settings.audio.automixStyle.options.smooth' },
                  { value: 'quick', label: 'settings.audio.automixStyle.options.quick' },
              ],
          },
          {
              kind: 'toggle',
              setting: 'automixTempoMatch',
              exclusiveLock: true,
              label: 'settings.audio.automixTempoMatch.label',
              description: 'settings.audio.automixTempoMatch.description',
              showWhen: [{ setting: 'automix', equals: true }],
          },
      ]
    : [];

export const audioTab: SettingsTab = {
    id: 'audio',
    label: 'settings.tabs.audio',
    groups: [
        {
            title: 'settings.audio.groups.playback',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.audio.deviceSync.label',
                    description: 'settings.audio.deviceSync.description',
                    keywords: 'settings.audio.deviceSync.keywords',
                    Component: DeviceSyncRow,
                },
                {
                    kind: 'custom',
                    label: 'settings.audio.deviceName.label',
                    description: 'settings.audio.deviceName.description',
                    keywords: 'settings.audio.deviceName.keywords',
                    Component: DeviceNameRow,
                },
                {
                    kind: 'custom',
                    label: 'settings.audio.streamingQuality.label',
                    description: 'settings.audio.streamingQuality.description',
                    keywords: 'settings.audio.streamingQuality.keywords',
                    Component: StreamingQualityRow,
                },
                ...exclusiveItems,
                {
                    kind: 'toggle',
                    setting: 'continuePlayback',
                    label: 'settings.audio.continuePlayback.label',
                    description: 'settings.audio.continuePlayback.description',
                    keywords: 'settings.audio.continuePlayback.keywords',
                },
                {
                    kind: 'toggle',
                    setting: 'crossfade',
                    exclusiveLock: true,
                    label: 'settings.audio.crossfade.label',
                    description: 'settings.audio.crossfade.description',
                },
                {
                    kind: 'custom',
                    label: 'settings.audio.crossfadeDuration.label',
                    description: 'settings.audio.crossfadeDuration.description',
                    Component: CrossfadeDurationRow,
                    exclusiveLock: true,
                },
                ...automixItems,
                {
                    kind: 'toggle',
                    setting: 'silenceRemoval',
                    exclusiveLock: true,
                    label: 'settings.audio.silenceRemoval.label',
                    description: 'settings.audio.silenceRemoval.description',
                },
                {
                    kind: 'custom',
                    label: 'settings.audio.playbackSpeed.label',
                    description: 'settings.audio.playbackSpeed.description',
                    Component: PlaybackSpeedRow,
                    exclusiveLock: true,
                },
                {
                    kind: 'toggle',
                    setting: 'preservePitch',
                    exclusiveLock: true,
                    label: 'settings.audio.preservePitch.label',
                    description: 'settings.audio.preservePitch.description',
                },
            ],
        },
        {
            title: 'settings.audio.groups.volume',
            items: [
                {
                    kind: 'select',
                    setting: 'replayGainMode',
                    exclusiveLock: true,
                    label: 'settings.audio.replayGainMode.label',
                    description: 'settings.audio.replayGainMode.description',
                    options: [
                        { value: 'off', label: 'settings.audio.replayGainMode.options.off' },
                        { value: 'track', label: 'settings.audio.replayGainMode.options.track' },
                        { value: 'album', label: 'settings.audio.replayGainMode.options.album' },
                    ],
                },
                {
                    kind: 'number',
                    setting: 'replayGainPreamp',
                    exclusiveLock: true,
                    label: 'settings.audio.replayGainPreamp.label',
                    description: 'settings.audio.replayGainPreamp.description',
                    min: -60,
                    max: 20,
                    step: 0.5,
                    unit: 'settings.units.decibels',
                },
                {
                    kind: 'toggle',
                    setting: 'exponentialVolume',
                    label: 'settings.audio.exponentialVolume.label',
                    description: 'settings.audio.exponentialVolume.description',
                },
                {
                    kind: 'toggle',
                    setting: 'pauseOnMute',
                    label: 'settings.audio.pauseOnMute.label',
                    description: 'settings.audio.pauseOnMute.description',
                },
                {
                    kind: 'toggle',
                    setting: 'monoAudio',
                    exclusiveLock: true,
                    label: 'settings.audio.monoAudio.label',
                    description: 'settings.audio.monoAudio.description',
                },
            ],
        },
        {
            title: 'settings.audio.groups.spatialAudio',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.audio.binaural.label',
                    description: 'settings.audio.binaural.description',
                    keywords: 'settings.audio.binaural.keywords',
                    Component: BinauralPanel,
                    exclusiveLock: true,
                },
            ],
        },
        {
            title: 'settings.audio.groups.equalizer',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.audio.eqStudio.label',
                    description: 'settings.audio.eqStudio.description',
                    keywords: 'settings.audio.eqStudio.keywords',
                    Component: EqStudio,
                    exclusiveLock: true,
                },
            ],
        },
    ],
};
