import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { audioGraph } from '@/engine/audio/graph';
import { CROSSFEED_PRESETS, HRTF_PRESETS } from '@/engine/audio/binaural';
import type { BinauralConfig } from '@/engine/storage/settings-schema';
import type { MessageKey } from '@/i18n/keys';
import { useSettingState } from '@/stores/settings';
import { Select, Slider } from '@/ui';
import { decimal } from '../format';
import { SettingRow } from '../rows/SettingRow';
import { SwitchRow } from '../rows/SwitchRow';
import styles from '../rows/Rows.module.css';

type HrtfPreset = keyof typeof HRTF_PRESETS;
type CrossfeedLevel = keyof typeof CROSSFEED_PRESETS;

const HRTF_ANGLES: Record<HrtfPreset, string> = { intimate: '±22°', studio: '±30°', wide: '±45°' };

const HRTF_LABELS: Record<HrtfPreset, MessageKey> = {
    intimate: 'settings.audio.binaural.hrtfPresets.intimate',
    studio: 'settings.audio.binaural.hrtfPresets.studio',
    wide: 'settings.audio.binaural.hrtfPresets.wide',
};

const CROSSFEED_LABELS: Record<CrossfeedLevel, MessageKey> = {
    low: 'settings.audio.binaural.crossfeedLevels.low',
    medium: 'settings.audio.binaural.crossfeedLevels.medium',
    high: 'settings.audio.binaural.crossfeedLevels.high',
};

const subscribe = (listener: () => void) => audioGraph.onGraphChange(listener);

const statusSnapshot = (): string => {
    const status = audioGraph.binauralStatus;
    if (!status) return 'idle';
    return status.mode === 'multichannel' ? `multichannel:${status.channels}` : 'stereo';
};

export function BinauralPanel() {
    const { t } = useTranslation();
    const [config, setConfig] = useSettingState('binaural');
    const snapshot = useSyncExternalStore(subscribe, statusSnapshot);
    const update = (patch: Partial<BinauralConfig>) => setConfig({ ...config, ...patch });

    const [mode, channels] = snapshot.split(':');
    const status =
        mode === 'idle'
            ? t('settings.audio.binaural.status.idle')
            : mode === 'multichannel'
              ? t('settings.audio.binaural.status.multichannel', { count: Number(channels) })
              : t('settings.audio.binaural.status.stereo');

    const crossfeedOptions = (Object.keys(CROSSFEED_LABELS) as CrossfeedLevel[]).map((level) => ({
        value: level,
        label: t(CROSSFEED_LABELS[level]),
    }));
    const hrtfOptions = (Object.keys(HRTF_LABELS) as HrtfPreset[]).map((preset) => ({
        value: preset,
        label: t('settings.audio.binaural.hrtfOption', { name: t(HRTF_LABELS[preset]), angle: HRTF_ANGLES[preset] }),
    }));

    return (
        <>
            <SwitchRow
                label={t('settings.audio.binaural.label')}
                description={config.enabled ? status : t('settings.audio.binaural.description')}
                checked={config.enabled}
                onCheckedChange={(enabled) => update({ enabled })}
            />
            {config.enabled && (
                <>
                    <SwitchRow
                        label={t('settings.audio.binaural.crossfeed.label')}
                        description={t('settings.audio.binaural.crossfeed.description')}
                        checked={config.crossfeedEnabled}
                        onCheckedChange={(crossfeedEnabled) => update({ crossfeedEnabled })}
                    />
                    {config.crossfeedEnabled && (
                        <SettingRow label={t('settings.audio.binaural.crossfeedLevel')}>
                            <Select
                                className={styles.select}
                                aria-label={t('settings.audio.binaural.crossfeedLevel')}
                                options={crossfeedOptions}
                                value={config.crossfeedLevel}
                                onValueChange={(crossfeedLevel) => update({ crossfeedLevel })}
                            />
                        </SettingRow>
                    )}
                    <SettingRow
                        label={t('settings.audio.binaural.hrtfPreset.label')}
                        description={t('settings.audio.binaural.hrtfPreset.description')}
                    >
                        <Select
                            className={styles.select}
                            aria-label={t('settings.audio.binaural.hrtfPreset.label')}
                            options={hrtfOptions}
                            value={config.hrtfPreset}
                            onValueChange={(hrtfPreset) => update({ hrtfPreset })}
                        />
                    </SettingRow>
                    <SwitchRow
                        label={t('settings.audio.binaural.stereoWidth.label')}
                        description={t('settings.audio.binaural.stereoWidth.description')}
                        checked={config.wideningEnabled}
                        onCheckedChange={(wideningEnabled) => update({ wideningEnabled })}
                    />
                    {config.wideningEnabled && (
                        <SettingRow label={t('settings.audio.binaural.widthAmount')} wide>
                            <Slider
                                className={styles.slider}
                                label={t('settings.audio.binaural.widthAmount')}
                                value={config.wideningAmount}
                                min={0}
                                max={2}
                                step={0.1}
                                formatValue={decimal}
                                onCommit={(wideningAmount) => update({ wideningAmount })}
                            />
                            <span className={styles.value}>{decimal(config.wideningAmount)}</span>
                        </SettingRow>
                    )}
                </>
            )}
        </>
    );
}
