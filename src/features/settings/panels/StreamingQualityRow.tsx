import { useTranslation } from 'react-i18next';
import type { MessageKey } from '@/i18n/keys';
import type { Quality } from '@/lib/quality';
import { usePlayer } from '@/stores/player';
import { Select } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import styles from '../rows/Rows.module.css';

const OPTIONS: { value: Quality; label: MessageKey }[] = [
    { value: 'LOSSLESS', label: 'settings.quality.lossless' },
    { value: 'HIGH', label: 'settings.quality.high' },
    { value: 'LOW', label: 'settings.quality.low' },
];

export function StreamingQualityRow() {
    const { t } = useTranslation();
    const quality = usePlayer((state) => state.quality);
    const setQuality = usePlayer((state) => state.setQuality);
    return (
        <SettingRow
            label={t('settings.audio.streamingQuality.label')}
            description={t('settings.audio.streamingQuality.description')}
        >
            <Select
                className={styles.select}
                aria-label={t('settings.audio.streamingQuality.label')}
                options={OPTIONS.map((option) => ({ value: option.value, label: t(option.label) }))}
                value={quality}
                onValueChange={(value) => setQuality(value as Quality)}
            />
        </SettingRow>
    );
}
