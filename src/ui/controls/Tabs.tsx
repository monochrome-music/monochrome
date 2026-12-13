import clsx from 'clsx';
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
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
    const listRef = useRef<HTMLDivElement>(null);

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const enabled = items.filter((item) => !item.disabled);
        const index = enabled.findIndex((item) => item.value === value);
        const moves: Record<string, number> = {
            ArrowRight: index + 1,
            ArrowLeft: index - 1,
            Home: 0,
            End: enabled.length - 1,
        };
        if (!(event.key in moves)) return;
        event.preventDefault();
        const target = enabled[((moves[event.key] ?? 0) + enabled.length) % enabled.length];
        if (!target) return;
        onChange(target.value);
        listRef.current?.querySelector<HTMLElement>(`[data-value="${CSS.escape(target.value)}"]`)?.focus();
    };

    return (
        <div
            ref={listRef}
            role="tablist"
            aria-label={label}
            className={clsx(styles.list, styles[variant], className)}
            onKeyDown={onKeyDown}
        >
            {items.map((item) => {
                const selected = item.value === value;
                return (
                    <button
                        key={item.value}
                        type="button"
                        role="tab"
                        data-value={item.value}
                        aria-selected={selected}
                        tabIndex={selected ? 0 : -1}
                        disabled={item.disabled}
                        className={styles.tab}
                        onClick={() => onChange(item.value)}
                    >
                        {item.label}
                    </button>
                );
            })}
        </div>
    );
}
