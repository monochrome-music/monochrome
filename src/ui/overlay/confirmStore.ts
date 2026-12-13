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

interface ConfirmState {
    request: ConfirmRequest | null;
    open: boolean;
}

let state: ConfirmState = { request: null, open: false };
const listeners = new Set<() => void>();

const emit = (next: ConfirmState) => {
    state = next;
    listeners.forEach((listener) => listener());
};

export const confirmStore = {
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
    getSnapshot: () => state,
    settle(confirmed: boolean) {
        if (!state.open) return;
        state.request?.resolve(confirmed);
        emit({ request: state.request, open: false });
    },
};

export function confirm(options: ConfirmOptions) {
    if (state.open) state.request?.resolve(false);
    return new Promise<boolean>((resolve) => emit({ request: { ...options, resolve }, open: true }));
}
