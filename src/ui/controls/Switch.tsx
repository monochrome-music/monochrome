import clsx from 'clsx';
import type { ButtonHTMLAttributes } from 'react';
import styles from './Switch.module.css';

interface SwitchProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'role'> {
    checked: boolean;
    onCheckedChange?: (checked: boolean) => void;
    label?: string;
    size?: 'sm' | 'md';
}

export function Switch({ checked, onCheckedChange, label, size = 'md', className, ...rest }: SwitchProps) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            className={clsx(styles.switch, styles[size], className)}
            onClick={() => onCheckedChange?.(!checked)}
            {...rest}
        >
            <span className={styles.thumb} />
        </button>
    );
}
