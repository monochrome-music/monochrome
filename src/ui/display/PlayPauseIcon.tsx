import clsx from 'clsx';
import styles from './PlayPauseIcon.module.css';

const PATHS = {
    play: ['M6 3 L13 7.5 L13 16.5 L6 21 Z', 'M13 7.5 L20 12 L20 12 L13 16.5 Z'],
    pause: ['M6 4 L10 4 L10 20 L6 20 Z', 'M14 4 L18 4 L18 20 L14 20 Z'],
} as const;

interface PlayPauseIconProps {
    playing: boolean;
    loading?: boolean;
    className?: string;
}

export function PlayPauseIcon({ playing, loading = false, className }: PlayPauseIconProps) {
    const [left, right] = PATHS[playing ? 'pause' : 'play'];
    return (
        <span
            className={clsx(styles.root, className)}
            data-playing={playing || undefined}
            data-loading={loading || undefined}
            aria-hidden="true"
        >
            <svg viewBox="0 0 24 24" className={styles.glyph}>
                <path d={left} className={clsx(styles.shape, styles.left)} />
                <path d={right} className={clsx(styles.shape, styles.right)} />
            </svg>
            <svg viewBox="0 0 24 24" className={styles.spinner}>
                <circle cx="12" cy="12" r="9" pathLength="100" className={styles.arc} />
            </svg>
        </span>
    );
}
