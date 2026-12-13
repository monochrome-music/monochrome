import type { ReactNode } from 'react';
import { toast as sonner } from 'sonner';

type ToastVariant = 'default' | 'success' | 'error' | 'warning';

interface ToastOptions {
    id?: string;
    description?: ReactNode;
    variant?: ToastVariant;
    duration?: number;
    action?: { label: string; onClick: () => void };
}

const SHOW = {
    default: sonner,
    success: sonner.success,
    error: sonner.error,
    warning: sonner.warning,
};

let counter = 0;

function show(title: ReactNode, options: ToastOptions = {}) {
    const id = options.id ?? `toast-${++counter}`;
    const variant = options.variant ?? 'default';
    const duration = options.duration ?? (variant === 'error' ? 6000 : 4000);
    SHOW[variant](title, {
        id,
        description: options.description,
        action: options.action,
        duration: duration > 0 ? duration : Infinity,
    });
    return id;
}

const withVariant =
    (variant: ToastVariant) =>
    (title: ReactNode, options?: Omit<ToastOptions, 'variant'>): string =>
        show(title, { ...options, variant });

export const toast = Object.assign(show, {
    success: withVariant('success'),
    error: withVariant('error'),
    warning: withVariant('warning'),
    dismiss: (id: string) => {
        sonner.dismiss(id);
    },
});
