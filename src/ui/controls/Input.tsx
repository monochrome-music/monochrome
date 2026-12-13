import { Input as BaseInput } from '@base-ui/react/input';
import clsx from 'clsx';
import type { InputHTMLAttributes, ReactNode, Ref } from 'react';
import styles from './Input.module.css';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
    icon?: ReactNode;
    end?: ReactNode;
    size?: 'md' | 'lg';
    invalid?: boolean;
    wrapperClassName?: string;
    ref?: Ref<HTMLInputElement>;
}

export function Input({ icon, end, size = 'md', invalid, className, wrapperClassName, ...rest }: InputProps) {
    return (
        <div className={clsx(styles.wrapper, styles[size], wrapperClassName)}>
            {icon && <span className={styles.icon}>{icon}</span>}
            <BaseInput
                className={clsx(
                    styles.input,
                    icon !== undefined && styles.withIcon,
                    end !== undefined && styles.withEnd,
                    className
                )}
                aria-invalid={invalid || undefined}
                {...rest}
            />
            {end && <span className={styles.end}>{end}</span>}
        </div>
    );
}
