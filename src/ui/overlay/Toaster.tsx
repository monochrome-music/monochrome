import { CircleAlert, CircleCheck, TriangleAlert, X } from 'lucide-react';
import { Toaster as Sonner } from 'sonner';
import styles from './Toaster.module.css';

const ICONS = {
    success: <CircleCheck />,
    error: <CircleAlert />,
    warning: <TriangleAlert />,
    close: <X />,
};

const BOTTOM = 'calc(var(--player-height) + var(--player-inset) * 2)';
const OFFSET = { bottom: BOTTOM, right: 'var(--space-5)' };
const MOBILE_OFFSET = { bottom: BOTTOM, left: 'var(--space-4)', right: 'var(--space-4)' };

const TOAST_OPTIONS = {
    unstyled: true,
    classNames: {
        toast: styles.toast,
        success: styles.success,
        error: styles.error,
        warning: styles.warning,
        icon: styles.icon,
        content: styles.content,
        title: styles.title,
        description: styles.description,
        actionButton: styles.action,
        closeButton: styles.close,
    },
};

export function Toaster() {
    return (
        <Sonner
            position="bottom-right"
            expand
            closeButton
            visibleToasts={4}
            gap={8}
            offset={OFFSET}
            mobileOffset={MOBILE_OFFSET}
            icons={ICONS}
            containerAriaLabel="Notifications"
            className={styles.region}
            toastOptions={TOAST_OPTIONS}
        />
    );
}
