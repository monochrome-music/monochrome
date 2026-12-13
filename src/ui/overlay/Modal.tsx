import clsx from 'clsx';
import { X } from 'lucide-react';
import { useId, useState, type MouseEvent, type ReactNode } from 'react';
import { IconButton } from '../controls/IconButton';
import styles from './Modal.module.css';
import { Portal } from './Portal';
import { useFocusTrap } from './useFocusTrap';
import { useLayer } from './useLayer';

interface ModalProps {
    open: boolean;
    onClose: () => void;
    title?: ReactNode;
    description?: ReactNode;
    label?: string;
    size?: 'sm' | 'md' | 'lg' | 'xl';
    footer?: ReactNode;
    dismissible?: boolean;
    hideClose?: boolean;
    className?: string;
    children?: ReactNode;
}

interface ModalHeaderProps {
    title?: ReactNode;
    titleId: string;
    description?: ReactNode;
    descriptionId: string;
    onClose?: () => void;
}

function ModalHeader({ title, titleId, description, descriptionId, onClose }: ModalHeaderProps) {
    return (
        <header className={styles.header}>
            <div className={styles.heading}>
                {title && (
                    <h2 id={titleId} className={styles.title}>
                        {title}
                    </h2>
                )}
                {description && (
                    <p id={descriptionId} className={styles.description}>
                        {description}
                    </p>
                )}
            </div>
            {onClose && (
                <IconButton label="Close" icon={<X />} size="sm" round className={styles.close} onClick={onClose} />
            )}
        </header>
    );
}

function ModalDialog({
    onClose,
    title,
    description,
    label,
    size = 'md',
    footer,
    dismissible = true,
    hideClose = false,
    className,
    children,
}: Omit<ModalProps, 'open'>) {
    const [dialog, setDialog] = useState<HTMLDivElement | null>(null);
    const titleId = useId();
    const descriptionId = useId();
    const requestClose = () => {
        if (dismissible) onClose();
    };

    useFocusTrap(dialog, true);
    useLayer(true, requestClose);

    const onBackdrop = (event: MouseEvent<HTMLDivElement>) => {
        if (event.target === event.currentTarget) requestClose();
    };

    return (
        <Portal>
            <div className={styles.backdrop} onMouseDown={onBackdrop}>
                <div
                    ref={setDialog}
                    role="dialog"
                    aria-modal="true"
                    aria-label={title ? undefined : label}
                    aria-labelledby={title ? titleId : undefined}
                    aria-describedby={description ? descriptionId : undefined}
                    tabIndex={-1}
                    className={clsx(styles.dialog, styles[size], className)}
                >
                    {(title || !hideClose) && (
                        <ModalHeader
                            title={title}
                            titleId={titleId}
                            description={description}
                            descriptionId={descriptionId}
                            onClose={hideClose ? undefined : onClose}
                        />
                    )}
                    {children !== undefined && <div className={styles.body}>{children}</div>}
                    {footer && <footer className={styles.footer}>{footer}</footer>}
                </div>
            </div>
        </Portal>
    );
}

export function Modal({ open, ...rest }: ModalProps) {
    return open ? <ModalDialog {...rest} /> : null;
}
