import clsx from 'clsx';
import styles from './Spinner.module.css';

interface SpinnerProps {
    size?: 'sm' | 'md' | 'lg';
    label?: string;
    className?: string;
}

export function Spinner({ size = 'md', label = 'Loading', className }: SpinnerProps) {
    return (
        <span
            className={clsx(styles.spinner, styles[size], className)}
            role={label ? 'status' : undefined}
            aria-label={label || undefined}
            aria-hidden={label ? undefined : true}
        />
    );
}
