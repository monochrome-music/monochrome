import { Menu as BaseMenu } from '@base-ui/react/menu';
import clsx from 'clsx';
import { use, type ReactNode } from 'react';
import styles from './Menu.module.css';
import { placementProps } from './placement';
import { PortalContext } from './portalContext';
import type { Placement } from './useAnchoredPosition';

interface MenuSurfaceProps {
    placement: Placement;
    anchor?: BaseMenu.Positioner.Props['anchor'];
    label?: string;
    id?: string;
    className?: string;
    children: ReactNode;
}

export function MenuSurface({ placement, anchor, label, id, className, children }: MenuSurfaceProps) {
    const root = use(PortalContext);
    return (
        <BaseMenu.Portal container={root ?? undefined}>
            <BaseMenu.Positioner
                className={styles.positioner}
                anchor={anchor}
                sideOffset={6}
                collisionPadding={8}
                {...placementProps(placement)}
            >
                <BaseMenu.Popup
                    id={id}
                    aria-label={label}
                    className={clsx(styles.menu, className)}
                    onContextMenu={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                    }}
                >
                    {children}
                </BaseMenu.Popup>
            </BaseMenu.Positioner>
        </BaseMenu.Portal>
    );
}
