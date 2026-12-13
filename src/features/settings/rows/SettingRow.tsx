import type { ReactNode } from 'react';
import styles from './Rows.module.css';

interface SettingRowProps {
    label: ReactNode;
    description?: ReactNode;
    disabled?: boolean;
    wide?: boolean;
    children?: ReactNode;
}

export function SettingRow({ label, description, disabled, wide, children }: SettingRowProps) {
    return (
        <div className={styles.row} data-disabled={disabled || undefined} data-wide={wide || undefined}>
            <div className={styles.text}>
                <span className={styles.label}>{label}</span>
                {description && <span className={styles.description}>{description}</span>}
            </div>
            {children && <div className={styles.control}>{children}</div>}
        </div>
    );
}
