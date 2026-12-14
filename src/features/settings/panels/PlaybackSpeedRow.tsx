import { RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { resetSettingValue, useSettingState } from '@/stores/settings';
import { IconButton, Input, Slider } from '@/ui';
import { multiplier } from '../format';
import { SettingRow } from '../rows/SettingRow';
import styles from '../rows/Rows.module.css';

export function PlaybackSpeedRow() {
    const { t } = useTranslation();
    const [speed, setSpeed] = useSettingState('playbackSpeed');
    return (
        <SettingRow
            label={t('settings.audio.playbackSpeed.label')}
            description={t('settings.audio.playbackSpeed.description')}
            wide
        >
            <Slider
                className={styles.slider}
                label={t('settings.audio.playbackSpeed.label')}
                value={speed}
                min={0.25}
                max={4}
                step={0.05}
                formatValue={multiplier}
                onCommit={setSpeed}
            />
            <Input
                type="number"
                wrapperClassName={styles.number}
                aria-label={t('settings.audio.playbackSpeed.valueLabel')}
                min={0.01}
                max={100}
                step={0.01}
                value={speed}
                onChange={(event) => {
                    const next = event.target.valueAsNumber;
                    if (Number.isFinite(next) && next > 0) setSpeed(next);
                }}
            />
            <IconButton
                label={t('settings.audio.playbackSpeed.reset')}
                icon={<RotateCcw />}
                size="sm"
                onClick={() => resetSettingValue('playbackSpeed')}
            />
        </SettingRow>
    );
}
