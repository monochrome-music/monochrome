import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';
import type { Ref, SelectHTMLAttributes } from 'react';
import styles from './Input.module.css';

export interface SelectOption {
    value: string;
    label: string;
    disabled?: boolean;
}

interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> {
    options: SelectOption[];
    onValueChange?: (value: string) => void;
    wrapperClassName?: string;
    ref?: Ref<HTMLSelectElement>;
}

export function Select({ options, onValueChange, className, wrapperClassName, ...rest }: SelectProps) {
    return (
        <div className={clsx(styles.wrapper, wrapperClassName)}>
            <select
                className={clsx(styles.select, className)}
                onChange={(event) => onValueChange?.(event.target.value)}
                {...rest}
            >
                {options.map((option) => (
                    <option key={option.value} value={option.value} disabled={option.disabled}>
                        {option.label}
                    </option>
                ))}
            </select>
            <span className={styles.chevron}>
                <ChevronDown />
            </span>
        </div>
    );
}
