const holds = new Set<symbol>();

const warnBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();

export const isBusy = (): boolean => holds.size > 0;

export const holdBusy = (): (() => void) => {
    const hold = Symbol('busy');
    if (!holds.size && typeof window !== 'undefined') window.addEventListener('beforeunload', warnBeforeUnload);
    holds.add(hold);
    return () => {
        if (!holds.delete(hold) || holds.size || typeof window === 'undefined') return;
        window.removeEventListener('beforeunload', warnBeforeUnload);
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
