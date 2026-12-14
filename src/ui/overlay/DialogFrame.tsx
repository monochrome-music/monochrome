import { Dialog } from '@base-ui/react/dialog';
import clsx from 'clsx';
import { X } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '../controls/IconButton';
import styles from './Modal.module.css';

export interface DialogFrameProps {
    title?: ReactNode;
    description?: ReactNode;
    label?: string;
    size?: 'sm' | 'md' | 'lg' | 'xl';
    footer?: ReactNode;
    hideClose?: boolean;
    className?: string;
    children?: ReactNode;
}

export function DialogFrame({
    title,
    description,
    label,
    size = 'md',
    footer,
    hideClose = false,
    className,
    children,
    onClose,
}: DialogFrameProps & { onClose: () => void }) {
    const { t } = useTranslation();
    const popupRef = useRef<HTMLDivElement>(null);
    const initialFocus = () => popupRef.current?.querySelector<HTMLElement>('[data-autofocus]') ?? true;

    return (
        <Dialog.Portal>
            <Dialog.Backdrop className={styles.backdrop} />
            <Dialog.Viewport className={styles.viewport}>
                <Dialog.Popup
                    ref={popupRef}
                    aria-label={title ? undefined : label}
                    initialFocus={initialFocus}
                    className={clsx(styles.dialog, styles[size], className)}
                >
                    {(title || !hideClose) && (
                        <header className={styles.header}>
                            <div className={styles.heading}>
                                {title && <Dialog.Title className={styles.title}>{title}</Dialog.Title>}
                                {description && (
                                    <Dialog.Description className={styles.description}>
                                        {description}
                                    </Dialog.Description>
                                )}
                            </div>
                            {!hideClose && (
                                <IconButton
                                    label={t('common.actions.close')}
                                    icon={<X />}
                                    size="sm"
                                    round
                                    className={styles.close}
                                    onClick={onClose}
                                />
                            )}
                        </header>
                    )}
                    {children !== undefined && <div className={styles.body}>{children}</div>}
                    {footer && <footer className={styles.footer}>{footer}</footer>}
                </Dialog.Popup>
            </Dialog.Viewport>
        </Dialog.Portal>
    );
}
