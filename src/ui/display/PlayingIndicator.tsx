import clsx from 'clsx';
import styles from './PlayingIndicator.module.css';

export function PlayingIndicator({ paused = false, className }: { paused?: boolean; className?: string }) {
    return (
        <span
            className={clsx(styles.bars, paused && styles.paused, className)}
            role="img"
            aria-label={paused ? 'Paused' : 'Now playing'}
        >
            <span />
            <span />
            <span />
        </span>
    );
}
