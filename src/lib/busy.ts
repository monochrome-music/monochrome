const holds = new Set<symbol>();

const listeners = new Set<(busy: boolean) => void>();

export const subscribeBusy = (listener: (busy: boolean) => void): (() => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
};

const warnBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();

export const isBusy = (): boolean => holds.size > 0;

export const holdBusy = (): (() => void) => {
    const hold = Symbol('busy');
    if (!holds.size && typeof window !== 'undefined') window.addEventListener('beforeunload', warnBeforeUnload);
    holds.add(hold);
    if (holds.size === 1) listeners.forEach((listener) => listener(true));
    return () => {
        if (!holds.delete(hold) || holds.size) return;
        listeners.forEach((listener) => listener(false));
        if (typeof window !== 'undefined') window.removeEventListener('beforeunload', warnBeforeUnload);
    };
};

const POLL_MS = 5000;

export const whenIdle = (run: () => void, blocked: () => boolean = isBusy, pollMs = POLL_MS): (() => void) => {
    if (!blocked()) {
        run();
        return () => undefined;
    }
    const timer = setInterval(() => {
        if (blocked()) return;
        clearInterval(timer);
        run();
    }, pollMs);
    return () => clearInterval(timer);
};
