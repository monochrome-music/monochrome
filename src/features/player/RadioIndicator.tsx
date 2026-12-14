import { useTranslation } from 'react-i18next';
import { usePlayer } from '@/stores/player';
import { Spinner } from '@/ui';
import styles from './RadioIndicator.module.css';

export function RadioIndicator() {
    const { t } = useTranslation();
    const loading = usePlayer((state) => state.radioLoading);
    if (!loading) return null;
    return (
        <div className={styles.indicator} role="status">
            <Spinner size="sm" label="" />
            <span>{t('player.radio.loading')}</span>
        </div>
    );
}
