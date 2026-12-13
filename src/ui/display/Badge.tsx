import clsx from 'clsx';
import type { HTMLAttributes } from 'react';
import styles from './Badge.module.css';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
    variant?: 'subtle' | 'outline' | 'solid' | 'danger';
    size?: 'sm' | 'md';
}

export function Badge({ variant = 'subtle', size = 'sm', className, ...rest }: BadgeProps) {
    return <span className={clsx(styles.badge, styles[variant], styles[size], className)} {...rest} />;
}

export function ExplicitBadge({ className }: { className?: string }) {
    return (
        <Badge className={className} title="Explicit" aria-label="Explicit">
            E
        </Badge>
    );
}
