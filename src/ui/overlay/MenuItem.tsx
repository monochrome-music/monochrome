import clsx from 'clsx';
import { Check } from 'lucide-react';
import { use, type ReactNode } from 'react';
import styles from './Menu.module.css';
import { MenuContext } from './menuContext';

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
    const { close } = use(MenuContext);
    const select = () => {
        if (disabled) return;
        onSelect?.();
        if (!keepOpen) close();
    };

    return (
        <button
            type="button"
            role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
            aria-checked={checked}
            aria-disabled={disabled || undefined}
            tabIndex={-1}
            className={clsx(styles.item, danger && styles.danger)}
            onClick={select}
        >
            {icon && <span className={styles.icon}>{icon}</span>}
            <span className={styles.text}>{children}</span>
            {hint && <span className={styles.hint}>{hint}</span>}
            {checked && <Check className={styles.check} aria-hidden="true" />}
        </button>
    );
}

export function MenuSeparator() {
    return <div role="separator" className={styles.separator} />;
}

export function MenuLabel({ children }: { children: ReactNode }) {
    return (
        <div role="presentation" className={styles.label}>
            {children}
        </div>
    );
}
