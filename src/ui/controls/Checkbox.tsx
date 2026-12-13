import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import clsx from 'clsx';
import { Check, Minus } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './Checkbox.module.css';

interface CheckboxProps extends Omit<
    BaseCheckbox.Root.Props,
    'checked' | 'onCheckedChange' | 'indeterminate' | 'className' | 'render'
> {
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
    indeterminate?: boolean;
    label?: ReactNode;
    className?: string;
}

export function Checkbox({ checked, onCheckedChange, indeterminate, label, className, ...rest }: CheckboxProps) {
    return (
        <label className={clsx(styles.root, className)}>
            <BaseCheckbox.Root
                className={styles.box}
                checked={checked}
                indeterminate={indeterminate}
                onCheckedChange={(next) => onCheckedChange(next)}
                {...rest}
            >
                <BaseCheckbox.Indicator className={styles.indicator}>
                    {indeterminate ? <Minus /> : <Check />}
                </BaseCheckbox.Indicator>
            </BaseCheckbox.Root>
            {label && <span className={styles.label}>{label}</span>}
        </label>
    );
}
