import { Button as BaseButton } from '@base-ui/react/button';
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { Spinner } from '../display/Spinner';
import styles from './Button.module.css';
import { buttonClass, type ButtonLook } from './buttonClass';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonLook {
    icon?: ReactNode;
    iconEnd?: ReactNode;
    loading?: boolean;
    ref?: Ref<HTMLButtonElement>;
}

export function Button({
    variant,
    size,
    icon,
    iconEnd,
    loading = false,
    pill,
    fullWidth,
    disabled,
    className,
    children,
    type = 'button',
    ...rest
}: ButtonProps) {
    return (
        <BaseButton
            type={type}
            className={buttonClass({ variant, size, pill, fullWidth, className })}
            disabled={disabled || loading}
            focusableWhenDisabled={loading}
            aria-busy={loading || undefined}
            {...rest}
        >
            {loading ? <Spinner size="sm" label="" /> : icon}
            {children !== undefined && <span className={styles.label}>{children}</span>}
            {iconEnd}
        </BaseButton>
    );
}
