import { useSyncExternalStore } from 'react';
import { audioGraph } from '@/engine/audio/graph';
import { CROSSFEED_PRESETS, HRTF_PRESETS } from '@/engine/audio/binaural';
import type { BinauralConfig } from '@/engine/storage/settings-schema';
import { useSettingState } from '@/stores/settings';
import { Select, Slider } from '@/ui';
import { decimal } from '../format';
import { SettingRow } from '../rows/SettingRow';
import { SwitchRow } from '../rows/SwitchRow';
import styles from '../rows/Rows.module.css';

const HRTF_ANGLES: Record<keyof typeof HRTF_PRESETS, string> = { intimate: '±22°', studio: '±30°', wide: '±45°' };

const CROSSFEED_OPTIONS = Object.keys(CROSSFEED_PRESETS).map((level) => ({
    value: level,
    label: level.charAt(0).toUpperCase() + level.slice(1),
}));

const HRTF_OPTIONS = (Object.keys(HRTF_PRESETS) as (keyof typeof HRTF_PRESETS)[]).map((preset) => ({
    value: preset,
    label: `${HRTF_PRESETS[preset].label} (${HRTF_ANGLES[preset]})`,
}));

const subscribe = (listener: () => void) => audioGraph.onGraphChange(listener);

const statusText = (): string => {
    const status = audioGraph.binauralStatus;
    if (!status) return 'Starts with playback';
    return status.mode === 'multichannel'
        ? `Multichannel HRTF (${status.channels} channels)`
        : 'Stereo: crossfeed and width';
};

export function BinauralPanel() {
    const [config, setConfig] = useSettingState('binaural');
    const status = useSyncExternalStore(subscribe, statusText);
    const update = (patch: Partial<BinauralConfig>) => setConfig({ ...config, ...patch });

    return (
        <>
            <SwitchRow
                label="Binaural / Spatial DSP"
                description={config.enabled ? status : 'HRTF rendering for 3D audio, crossfeed for stereo'}
                checked={config.enabled}
                onCheckedChange={(enabled) => update({ enabled })}
            />
            {config.enabled && (
                <>
                    <SwitchRow
                        label="Crossfeed"
                        description="Simulate speaker presentation on headphones"
                        checked={config.crossfeedEnabled}
                        onCheckedChange={(crossfeedEnabled) => update({ crossfeedEnabled })}
                    />
                    {config.crossfeedEnabled && (
                        <SettingRow label="Crossfeed Level">
                            <Select
                                className={styles.select}
                                aria-label="Crossfeed Level"
                                options={CROSSFEED_OPTIONS}
                                value={config.crossfeedLevel}
                                onValueChange={(crossfeedLevel) => update({ crossfeedLevel })}
                            />
                        </SettingRow>
                    )}
                    <SettingRow label="HRTF Preset" description="Virtual speaker angle for multichannel rendering">
                        <Select
                            className={styles.select}
                            aria-label="HRTF Preset"
                            options={HRTF_OPTIONS}
                            value={config.hrtfPreset}
                            onValueChange={(hrtfPreset) => update({ hrtfPreset })}
                        />
                    </SettingRow>
                    <SwitchRow
                        label="Stereo Width"
                        description="Adjust spatial width (0 = mono, 1 = neutral, 2 = wide)"
                        checked={config.wideningEnabled}
                        onCheckedChange={(wideningEnabled) => update({ wideningEnabled })}
                    />
                    {config.wideningEnabled && (
                        <SettingRow label="Width Amount" wide>
                            <Slider
                                className={styles.slider}
                                label="Width Amount"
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
