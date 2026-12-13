import { Tabs as BaseTabs } from '@base-ui/react/tabs';
import clsx from 'clsx';
import type { ReactNode } from 'react';
import styles from './Tabs.module.css';

export interface TabItem<T extends string> {
    value: T;
    label: ReactNode;
    disabled?: boolean;
}

interface TabsProps<T extends string> {
    items: TabItem<T>[];
    value: T;
    onChange: (value: T) => void;
    label: string;
    variant?: 'underline' | 'pill';
    className?: string;
}

export function Tabs<T extends string>({
    items,
    value,
    onChange,
    label,
    variant = 'underline',
    className,
}: TabsProps<T>) {
    const onValueChange = (next: unknown) => {
        const item = items.find((candidate) => candidate.value === next);
        if (item) onChange(item.value);
    };

    return (
        <BaseTabs.Root value={value} onValueChange={onValueChange} className={styles.root}>
            <BaseTabs.List aria-label={label} activateOnFocus className={clsx(styles.list, styles[variant], className)}>
                {items.map((item) => (
                    <BaseTabs.Tab key={item.value} value={item.value} disabled={item.disabled} className={styles.tab}>
                        {item.label}
                    </BaseTabs.Tab>
                ))}
                <BaseTabs.Indicator className={styles.indicator} />
            </BaseTabs.List>
        </BaseTabs.Root>
    );
}
