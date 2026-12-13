import { Meter as BaseMeter } from '@base-ui/react/meter';
import clsx from 'clsx';
import styles from './ProgressBar.module.css';

export interface MeterProps {
    value: number;
    label: string;
    tone?: 'default' | 'success' | 'warning' | 'danger';
    className?: string;
}

export function Meter({ value, label, tone = 'default', className }: MeterProps) {
    return (
        <BaseMeter.Root
            value={Math.min(1, Math.max(0, value)) * 100}
            aria-label={label}
            className={clsx(styles.track, styles[tone], className)}
        >
            <BaseMeter.Indicator className={styles.fill} />
        </BaseMeter.Root>
    );
}
