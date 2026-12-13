import { Button as BaseButton } from '@base-ui/react/button';
import clsx from 'clsx';
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import styles from './IconButton.module.css';

type IconButtonVariant = 'ghost' | 'secondary' | 'primary' | 'outline' | 'glass';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
    label: string;
    icon: ReactNode;
    variant?: IconButtonVariant;
    size?: 'xs' | 'sm' | 'md' | 'lg';
    round?: boolean;
    active?: boolean;
    ref?: Ref<HTMLButtonElement>;
}

export function IconButton({
    label,
    icon,
    variant = 'ghost',
    size = 'md',
    round = false,
    active = false,
    className,
    type = 'button',
    title,
    ...rest
}: IconButtonProps) {
    return (
        <BaseButton
            type={type}
            aria-label={label}
            title={title ?? label}
            data-active={active || undefined}
            className={clsx(styles.button, styles[variant], styles[size], round && styles.round, className)}
            {...rest}
        >
            {icon}
        </BaseButton>
    );
}
