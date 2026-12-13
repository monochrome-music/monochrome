import clsx from 'clsx';
import { CircleAlert, CircleCheck, TriangleAlert, X } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Portal } from './Portal';
import styles from './Toaster.module.css';
import { toast, toastStore, type ToastItem } from './toastStore';

const ICONS = {
    default: null,
    success: <CircleCheck />,
    error: <CircleAlert />,
    warning: <TriangleAlert />,
};

function Toast({ item }: { item: ToastItem }) {
    const [paused, setPaused] = useState(false);

    useEffect(() => {
        if (paused || item.duration <= 0) return;
        const timer = window.setTimeout(() => toast.dismiss(item.id), item.duration);
        return () => window.clearTimeout(timer);
    }, [item, paused]);

    return (
        <li
            className={clsx(styles.toast, styles[item.variant])}
            role={item.variant === 'error' ? 'alert' : 'status'}
            onPointerEnter={() => setPaused(true)}
            onPointerLeave={() => setPaused(false)}
        >
            {ICONS[item.variant] && <span className={styles.icon}>{ICONS[item.variant]}</span>}
            <div className={styles.content}>
                <p className={styles.title}>{item.title}</p>
                {item.description && <p className={styles.description}>{item.description}</p>}
            </div>
            {item.action && (
                <button
                    type="button"
                    className={styles.action}
                    onClick={() => {
                        item.action?.onClick();
                        toast.dismiss(item.id);
                    }}
                >
                    {item.action.label}
                </button>
            )}
            <button
                type="button"
                className={styles.close}
                aria-label="Dismiss notification"
                onClick={() => toast.dismiss(item.id)}
            >
                <X />
            </button>
        </li>
    );
}

export function Toaster() {
    const toasts = useSyncExternalStore(toastStore.subscribe, toastStore.getSnapshot);
    return (
        <Portal>
            <ol className={styles.region} aria-label="Notifications">
                {toasts.map((item) => (
                    <Toast key={item.id} item={item} />
                ))}
            </ol>
        </Portal>
    );
}
