import type { Quality } from '@/lib/quality';
import { usePlayer } from '@/stores/player';
import { Select } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import styles from '../rows/Rows.module.css';

const OPTIONS: { value: Quality; label: string }[] = [
    { value: 'LOSSLESS', label: 'Lossless' },
    { value: 'HIGH', label: 'High' },
    { value: 'LOW', label: 'Low' },
];

export function StreamingQualityRow() {
    const quality = usePlayer((state) => state.quality);
    const setQuality = usePlayer((state) => state.setQuality);
    return (
        <SettingRow label="Streaming Quality" description="Default quality for streams">
            <Select
                className={styles.select}
                aria-label="Streaming Quality"
                options={OPTIONS}
                value={quality}
                onValueChange={(value) => setQuality(value as Quality)}
            />
        </SettingRow>
    );
}
