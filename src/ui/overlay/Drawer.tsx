import { Drawer as BaseDrawer } from '@base-ui/react/drawer';
import clsx from 'clsx';
import type { ReactNode } from 'react';
import styles from './Drawer.module.css';
import { PanelHeader } from './PanelHeader';
import { useLayer } from './useLayer';

interface DrawerProps {
    open: boolean;
    onClose: () => void;
    title?: ReactNode;
    label?: string;
    actions?: ReactNode;
    side?: 'left' | 'right' | 'bottom';
    className?: string;
    children: ReactNode;
}

const SWIPE_DIRECTION = { left: 'left', right: 'right', bottom: 'down' } as const;

export function Drawer({ open, onClose, title, label, actions, side = 'right', className, children }: DrawerProps) {
    useLayer(open, onClose);

    return (
        <BaseDrawer.Root
            open={open}
            onOpenChange={(next) => {
                if (!next) onClose();
            }}
            swipeDirection={SWIPE_DIRECTION[side]}
        >
            <BaseDrawer.Portal>
                <BaseDrawer.Backdrop className={styles.backdrop} />
                <BaseDrawer.Viewport className={styles.viewport}>
                    <BaseDrawer.Popup
                        aria-label={title ? undefined : label}
                        className={clsx(styles.panel, styles[side], className)}
                    >
                        {title && (
                            <PanelHeader
                                title={<BaseDrawer.Title render={<span />}>{title}</BaseDrawer.Title>}
                                actions={actions}
                                onClose={onClose}
                            />
                        )}
                        <BaseDrawer.Content className={styles.body}>{children}</BaseDrawer.Content>
                    </BaseDrawer.Popup>
                </BaseDrawer.Viewport>
            </BaseDrawer.Portal>
        </BaseDrawer.Root>
    );
}
