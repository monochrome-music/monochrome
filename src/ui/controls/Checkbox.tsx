import clsx from 'clsx';
import { Check, Minus } from 'lucide-react';
import type { InputHTMLAttributes, ReactNode } from 'react';
import styles from './Checkbox.module.css';

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange' | 'checked'> {
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
    indeterminate?: boolean;
    label?: ReactNode;
}

export function Checkbox({ checked, onCheckedChange, indeterminate, label, className, ...rest }: CheckboxProps) {
    return (
        <label className={clsx(styles.root, className)}>
            <input
                type="checkbox"
                className={styles.input}
                checked={checked}
                aria-checked={indeterminate ? 'mixed' : checked}
                onChange={(event) => onCheckedChange(event.target.checked)}
                {...rest}
            />
            <span className={styles.box} aria-hidden="true">
                {indeterminate ? <Minus /> : checked && <Check />}
            </span>
            {label && <span className={styles.label}>{label}</span>}
        </label>
    );
}
