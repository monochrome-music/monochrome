import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup as BaseToggleGroup } from '@base-ui/react/toggle-group';
import clsx from 'clsx';
import type { ReactNode } from 'react';
import iconStyles from './IconButton.module.css';
import styles from './ToggleGroup.module.css';

export interface ToggleGroupItem<T extends string> {
    value: T;
    label: string;
    icon: ReactNode;
    disabled?: boolean;
}

interface ToggleGroupProps<T extends string> {
    items: ToggleGroupItem<T>[];
    value: T;
    onChange: (value: T) => void;
    label: string;
    size?: 'xs' | 'sm' | 'md' | 'lg';
    className?: string;
}

export function ToggleGroup<T extends string>({
    items,
    value,
    onChange,
    label,
    size = 'md',
    className,
}: ToggleGroupProps<T>) {
    const onValueChange = (next: unknown[]) => {
        const item = items.find((candidate) => candidate.value === next[0]);
        if (item) onChange(item.value);
    };

    return (
        <BaseToggleGroup
            value={[value]}
            onValueChange={onValueChange}
            aria-label={label}
            className={clsx(styles.group, className)}
        >
            {items.map((item) => (
                <Toggle
                    key={item.value}
                    value={item.value}
                    disabled={item.disabled}
                    aria-label={item.label}
                    title={item.label}
                    className={clsx(iconStyles.button, iconStyles.ghost, iconStyles[size])}
                >
                    {item.icon}
                </Toggle>
            ))}
        </BaseToggleGroup>
    );
}
