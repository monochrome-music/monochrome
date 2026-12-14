import clsx from 'clsx';
import type { HTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './Badge.module.css';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
    variant?: 'subtle' | 'outline' | 'solid' | 'danger';
    size?: 'sm' | 'md';
}

export function Badge({ variant = 'subtle', size = 'sm', className, ...rest }: BadgeProps) {
    return <span className={clsx(styles.badge, styles[variant], styles[size], className)} {...rest} />;
}

export function ExplicitBadge({ className }: { className?: string }) {
    const { t } = useTranslation();
    return (
        <Badge className={className} title={t('shell.ui.explicit.label')} aria-label={t('shell.ui.explicit.label')}>
            {t('shell.ui.explicit.badge')}
        </Badge>
    );
}
