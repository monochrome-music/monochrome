import clsx from 'clsx';
import type { ReactNode } from 'react';
import styles from './Field.module.css';

interface FieldProps {
    label: ReactNode;
    htmlFor?: string;
    hint?: ReactNode;
    error?: ReactNode;
    aside?: ReactNode;
    className?: string;
    children: ReactNode;
}

export function Field({ label, htmlFor, hint, error, aside, className, children }: FieldProps) {
    return (
        <div className={clsx(styles.field, className)}>
            <div className={styles.labelRow}>
                <label className={styles.label} htmlFor={htmlFor}>
                    {label}
                </label>
                {aside}
            </div>
            {children}
            {error ? (
                <p className={styles.error} role="alert">
                    {error}
                </p>
            ) : (
                hint && <p className={styles.hint}>{hint}</p>
            )}
        </div>
    );
}
