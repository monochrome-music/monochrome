import { useSetting, useSettingState } from '@/stores/settings';
import { Select } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import styles from '../rows/Rows.module.css';

const OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10, 12].map((value) => ({
    value: String(value),
    label: `${value} second${value === 1 ? '' : 's'}`,
}));

export function CrossfadeDurationRow() {
    const enabled = useSetting('crossfade');
    const [duration, setDuration] = useSettingState('crossfadeDuration');
    return (
        <SettingRow label="Crossfade Duration" description="How long tracks overlap" disabled={!enabled}>
            <Select
                className={styles.select}
                aria-label="Crossfade Duration"
                options={OPTIONS}
                value={String(duration)}
                disabled={!enabled}
                onValueChange={(value) => setDuration(Number(value))}
            />
        </SettingRow>
    );
}
