import { Progress } from '@base-ui/react/progress';
import clsx from 'clsx';
import styles from './ProgressBar.module.css';

export interface ProgressBarProps {
    value: number | null;
    label: string;
    tone?: 'default' | 'success' | 'warning' | 'danger';
    className?: string;
}

export function ProgressBar({ value, label, tone = 'default', className }: ProgressBarProps) {
    const percent = value === null ? null : Math.min(1, Math.max(0, value)) * 100;
    return (
        <Progress.Root
            value={percent}
            aria-label={label}
            className={clsx(styles.track, styles[tone], percent === null && styles.indeterminate, className)}
        >
            <Progress.Indicator className={styles.fill} />
        </Progress.Root>
    );
}
