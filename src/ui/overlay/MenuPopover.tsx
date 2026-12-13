import clsx from 'clsx';
import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import styles from './Menu.module.css';
import { MenuContext } from './menuContext';
import { Portal } from './Portal';
import { useAnchoredPosition, type Anchor, type Placement } from './useAnchoredPosition';
import { useDismiss } from './useDismiss';
import { useLayer } from './useLayer';

interface MenuPopoverProps {
    open: boolean;
    onClose: () => void;
    anchor: Anchor;
    placement?: Placement;
    label?: string;
    id?: string;
    className?: string;
    children: ReactNode;
}

const itemsIn = (menu: HTMLElement) =>
    Array.from(menu.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])'));

function MenuSurface({ onClose, anchor, placement, label, id, className, children }: Omit<MenuPopoverProps, 'open'>) {
    const [menu, setMenu] = useState<HTMLDivElement | null>(null);
    const anchorElement = anchor instanceof HTMLElement ? anchor : null;

    useAnchoredPosition(menu, anchor, placement);
    useDismiss(menu, anchorElement, true, onClose);
    useLayer(true, onClose);

    useEffect(() => {
        if (!menu) return;
        itemsIn(menu)[0]?.focus({ preventScroll: true });
        return () => {
            const active = document.activeElement;
            if (anchorElement?.isConnected && (active === document.body || menu.contains(active))) {
                anchorElement.focus({ preventScroll: true });
            }
        };
    }, [menu, anchorElement]);

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (!menu) return;
        if (event.key === 'Tab') {
            event.preventDefault();
            onClose();
            return;
        }
        const items = itemsIn(menu);
        const index = items.indexOf(document.activeElement as HTMLElement);
        const targets: Record<string, number> = {
            ArrowDown: index + 1,
            ArrowUp: index - 1,
            Home: 0,
            End: items.length - 1,
        };
        if (!(event.key in targets) || items.length === 0) return;
        event.preventDefault();
        const next = ((targets[event.key] ?? 0) + items.length) % items.length;
        items[next]?.focus();
    };

    return (
        <Portal>
            <div
                ref={setMenu}
                id={id}
                role="menu"
                aria-label={label}
                tabIndex={-1}
                className={clsx(styles.menu, className)}
                onKeyDown={onKeyDown}
                onContextMenu={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                }}
            >
                <MenuContext value={{ close: onClose }}>{children}</MenuContext>
            </div>
        </Portal>
    );
}

export function MenuPopover({ open, placement = 'bottom-start', ...rest }: MenuPopoverProps) {
    return open ? <MenuSurface placement={placement} {...rest} /> : null;
}
