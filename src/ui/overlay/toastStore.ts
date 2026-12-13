import type { ReactNode } from 'react';

type ToastVariant = 'default' | 'success' | 'error' | 'warning';

interface ToastOptions {
    id?: string;
    description?: ReactNode;
    variant?: ToastVariant;
    duration?: number;
    action?: { label: string; onClick: () => void };
}

export interface ToastItem extends Required<Pick<ToastOptions, 'id' | 'variant' | 'duration'>> {
    title: ReactNode;
    description?: ReactNode;
    action?: ToastOptions['action'];
}

const MAX_TOASTS = 4;
let toasts: ToastItem[] = [];
let counter = 0;
const listeners = new Set<() => void>();

const emit = (next: ToastItem[]) => {
    toasts = next;
    listeners.forEach((listener) => listener());
};

export const toastStore = {
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
    getSnapshot: () => toasts,
};

function dismiss(id: string) {
    emit(toasts.filter((item) => item.id !== id));
}

function show(title: ReactNode, options: ToastOptions = {}) {
    const id = options.id ?? `toast-${++counter}`;
    const item: ToastItem = {
        id,
        title,
        description: options.description,
        action: options.action,
        variant: options.variant ?? 'default',
        duration: options.duration ?? (options.variant === 'error' ? 6000 : 4000),
    };
    const exists = toasts.some((existing) => existing.id === id);
    emit(
        exists ? toasts.map((existing) => (existing.id === id ? item : existing)) : [...toasts, item].slice(-MAX_TOASTS)
    );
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
    dismiss,
});
