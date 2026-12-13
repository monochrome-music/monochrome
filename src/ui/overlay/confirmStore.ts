import type { ReactNode } from 'react';

interface ConfirmOptions {
    title: ReactNode;
    description?: ReactNode;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
}

interface ConfirmRequest extends ConfirmOptions {
    resolve: (confirmed: boolean) => void;
}

let current: ConfirmRequest | null = null;
const listeners = new Set<() => void>();

const emit = (next: ConfirmRequest | null) => {
    current = next;
    listeners.forEach((listener) => listener());
};

export const confirmStore = {
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
    getSnapshot: () => current,
    settle(confirmed: boolean) {
        current?.resolve(confirmed);
        emit(null);
    },
};

export function confirm(options: ConfirmOptions) {
    current?.resolve(false);
    return new Promise<boolean>((resolve) => emit({ ...options, resolve }));
}
