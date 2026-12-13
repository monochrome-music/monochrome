import { Select as BaseSelect } from '@base-ui/react/select';
import clsx from 'clsx';
import { Check, ChevronDown } from 'lucide-react';
import type { Ref } from 'react';
import inputStyles from './Input.module.css';
import styles from './Select.module.css';

export interface SelectOption {
    value: string;
    label: string;
    disabled?: boolean;
}

interface SelectProps {
    options: SelectOption[];
    value?: string;
    defaultValue?: string;
    onValueChange?: (value: string) => void;
    id?: string;
    name?: string;
    disabled?: boolean;
    required?: boolean;
    className?: string;
    wrapperClassName?: string;
    'aria-label'?: string;
    'aria-labelledby'?: string;
    'aria-describedby'?: string;
    ref?: Ref<HTMLButtonElement>;
}

export function Select({
    options,
    value,
    defaultValue,
    onValueChange,
    id,
    name,
    disabled,
    required,
    className,
    wrapperClassName,
    ref,
    ...aria
}: SelectProps) {
    return (
        <BaseSelect.Root
            items={options}
            value={value}
            defaultValue={defaultValue}
            onValueChange={(next) => {
                if (typeof next === 'string') onValueChange?.(next);
            }}
            name={name}
            disabled={disabled}
            required={required}
        >
            <div className={clsx(inputStyles.wrapper, wrapperClassName)}>
                <BaseSelect.Trigger
                    ref={ref}
                    id={id}
                    className={clsx(inputStyles.select, styles.trigger, className)}
                    {...aria}
                >
                    <BaseSelect.Value className={styles.value} />
                </BaseSelect.Trigger>
                <BaseSelect.Icon className={inputStyles.chevron}>
                    <ChevronDown />
                </BaseSelect.Icon>
            </div>
            <BaseSelect.Portal>
                <BaseSelect.Positioner className={styles.positioner} sideOffset={4}>
                    <BaseSelect.Popup className={styles.popup}>
                        <BaseSelect.List className={styles.list}>
                            {options.map((option) => (
                                <BaseSelect.Item
                                    key={option.value}
                                    value={option.value}
                                    disabled={option.disabled}
                                    className={styles.item}
                                >
                                    <BaseSelect.ItemIndicator className={styles.indicator}>
                                        <Check />
                                    </BaseSelect.ItemIndicator>
                                    <BaseSelect.ItemText className={styles.itemText}>
                                        {option.label}
                                    </BaseSelect.ItemText>
                                </BaseSelect.Item>
                            ))}
                        </BaseSelect.List>
                    </BaseSelect.Popup>
                </BaseSelect.Positioner>
            </BaseSelect.Portal>
        </BaseSelect.Root>
    );
}
