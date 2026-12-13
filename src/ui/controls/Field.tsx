import { Field as BaseField } from '@base-ui/react/field';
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
        <BaseField.Root className={clsx(styles.field, className)} invalid={error ? true : undefined}>
            <div className={styles.labelRow}>
                <BaseField.Label className={styles.label} {...(htmlFor !== undefined && { htmlFor })}>
                    {label}
                </BaseField.Label>
                {aside}
            </div>
            {children}
            {error ? (
                <BaseField.Error className={styles.error} role="alert" match>
                    {error}
                </BaseField.Error>
            ) : (
                hint && <BaseField.Description className={styles.hint}>{hint}</BaseField.Description>
            )}
        </BaseField.Root>
    );
}
