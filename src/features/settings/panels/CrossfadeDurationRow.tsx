import { useTranslation } from 'react-i18next';
import { getAutomixSupport } from '@/engine/automix/core';
import { useSetting, useSettingState } from '@/stores/settings';
import { Select } from '@/ui';
import { secondsLong } from '../format';
import { SettingRow } from '../rows/SettingRow';
import styles from '../rows/Rows.module.css';

const DURATIONS = [1, 2, 3, 4, 5, 6, 8, 10, 12];

export function CrossfadeDurationRow() {
    const { t } = useTranslation();
    const crossfade = useSetting('crossfade');
    const automix = useSetting('automix');
    const enabled = crossfade || (automix && getAutomixSupport().supported);
    const [duration, setDuration] = useSettingState('crossfadeDuration');
    const options = DURATIONS.map((value) => ({ value: String(value), label: secondsLong(value) }));
    return (
        <SettingRow
            label={t('settings.audio.crossfadeDuration.label')}
            description={t('settings.audio.crossfadeDuration.description')}
            disabled={!enabled}
        >
            <Select
                className={styles.select}
                aria-label={t('settings.audio.crossfadeDuration.label')}
                options={options}
                value={String(duration)}
                disabled={!enabled}
                onValueChange={(value) => setDuration(Number(value))}
            />
        </SettingRow>
    );
}
