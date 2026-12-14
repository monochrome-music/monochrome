import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import styles from './Spinner.module.css';

interface SpinnerProps {
    size?: 'sm' | 'md' | 'lg';
    label?: string;
    className?: string;
}

export function Spinner({ size = 'md', label, className }: SpinnerProps) {
    const { t } = useTranslation();
    const text = label ?? t('shell.ui.spinner.loading');
    return (
        <span
            className={clsx(styles.spinner, styles[size], className)}
            role={text ? 'status' : undefined}
            aria-label={text || undefined}
            aria-hidden={text ? undefined : true}
        />
    );
}
