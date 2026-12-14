import { useTranslation } from 'react-i18next';
import { Slider } from '@/ui';
import { decibels } from '../format';
import styles from './Eq.module.css';

export function PreampSlider({ value, onCommit }: { value: number; onCommit: (value: number) => void }) {
    const { t } = useTranslation();
    return (
        <div className={styles.preamp}>
            <span className={styles.preampLabel}>{t('settings.eq.preamp')}</span>
            <Slider
                className={styles.grow}
                label={t('settings.eq.preamp')}
                value={value}
                min={-20}
                max={20}
                step={0.1}
                formatValue={decibels}
                onCommit={onCommit}
            />
            <span className={styles.preampValue}>{decibels(value)}</span>
        </div>
    );
}
