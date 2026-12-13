import clsx from 'clsx';
import type { CSSProperties } from 'react';
import styles from './ProgressBar.module.css';

export interface ProgressBarProps {
    value: number | null;
    label: string;
    tone?: 'default' | 'success' | 'warning' | 'danger';
    className?: string;
}

export function ProgressBar({ value, label, tone = 'default', className }: ProgressBarProps) {
    const fraction = value === null ? null : Math.min(1, Math.max(0, value));
    return (
        <div
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={fraction === null ? undefined : Math.round(fraction * 100)}
            className={clsx(styles.track, styles[tone], fraction === null && styles.indeterminate, className)}
            style={{ '--progress': fraction ?? 0 } as CSSProperties}
        >
            <span className={styles.fill} />
        </div>
    );
}
