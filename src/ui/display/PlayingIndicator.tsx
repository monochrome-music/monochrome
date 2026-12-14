import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import styles from './PlayingIndicator.module.css';

export function PlayingIndicator({ paused = false, className }: { paused?: boolean; className?: string }) {
    const { t } = useTranslation();
    return (
        <span
            className={clsx(styles.bars, paused && styles.paused, className)}
            role="img"
            aria-label={paused ? t('shell.ui.playing.paused') : t('shell.ui.playing.nowPlaying')}
        >
            <span />
            <span />
            <span />
        </span>
    );
}
