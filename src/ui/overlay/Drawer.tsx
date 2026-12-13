import clsx from 'clsx';
import { useId, useState, type MouseEvent, type ReactNode } from 'react';
import styles from './Drawer.module.css';
import { PanelHeader } from './PanelHeader';
import { Portal } from './Portal';
import { useFocusTrap } from './useFocusTrap';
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

function DrawerPanel({
    onClose,
    title,
    label,
    actions,
    side = 'right',
    className,
    children,
}: Omit<DrawerProps, 'open'>) {
    const [panel, setPanel] = useState<HTMLDivElement | null>(null);
    const titleId = useId();
    useFocusTrap(panel, true);
    useLayer(true, onClose);

    const onBackdrop = (event: MouseEvent<HTMLDivElement>) => {
        if (event.target === event.currentTarget) onClose();
    };

    return (
        <Portal>
            <div className={styles.backdrop} onMouseDown={onBackdrop}>
                <div
                    ref={setPanel}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby={title ? titleId : undefined}
                    aria-label={title ? undefined : label}
                    tabIndex={-1}
                    className={clsx(styles.panel, styles[side], className)}
                >
                    {title && <PanelHeader title={title} titleId={titleId} actions={actions} onClose={onClose} />}
                    <div className={styles.body}>{children}</div>
                </div>
            </div>
        </Portal>
    );
}

export function Drawer({ open, ...rest }: DrawerProps) {
    return open ? <DrawerPanel {...rest} /> : null;
}
