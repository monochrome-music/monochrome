import { Menu as BaseMenu } from '@base-ui/react/menu';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './Menu.module.css';

interface MenuItemProps {
    icon?: ReactNode;
    children: ReactNode;
    onSelect?: () => void;
    danger?: boolean;
    disabled?: boolean;
    checked?: boolean;
    hint?: ReactNode;
    keepOpen?: boolean;
}

export function MenuItem({ icon, children, onSelect, danger, disabled, checked, hint, keepOpen }: MenuItemProps) {
    const className = clsx(styles.item, danger && styles.danger);
    const content = (
        <>
            {icon && <span className={styles.icon}>{icon}</span>}
            <span className={styles.text}>{children}</span>
            {hint && <span className={styles.hint}>{hint}</span>}
        </>
    );

    if (checked === undefined) {
        return (
            <BaseMenu.Item className={className} disabled={disabled} closeOnClick={!keepOpen} onClick={onSelect}>
                {content}
            </BaseMenu.Item>
        );
    }

    return (
        <BaseMenu.CheckboxItem
            className={className}
            checked={checked}
            disabled={disabled}
            closeOnClick={!keepOpen}
            onCheckedChange={() => onSelect?.()}
        >
            {content}
            {checked && <Check className={styles.check} aria-hidden="true" />}
        </BaseMenu.CheckboxItem>
    );
}

export function MenuSeparator() {
    return <BaseMenu.Separator className={styles.separator} />;
}

export function MenuLabel({ children }: { children: ReactNode }) {
    return (
        <div role="presentation" className={styles.label}>
            {children}
        </div>
    );
}
