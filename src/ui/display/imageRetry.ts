const RETRY_DELAYS = [1000, 4000];
const WAKE_GAP_MS = 20_000;
const WAKE_EVENTS = ['online', 'pageshow'] as const;

export const retryDelay = (src: string, retries: number): number | null =>
    /^https?:/.test(src) ? (RETRY_DELAYS[retries] ?? null) : null;

export const MAX_RETRIES = RETRY_DELAYS.length;

const listeners = new Set<() => void>();
let lastWake = 0;

const wake = () => {
    if (document.visibilityState === 'hidden' || !navigator.onLine) return;
    const now = Date.now();
    if (now - lastWake < WAKE_GAP_MS) return;
    lastWake = now;
    for (const listener of [...listeners]) listener();
};

const toggleListeners = (on: boolean) => {
    const method = on ? 'addEventListener' : 'removeEventListener';
    for (const event of WAKE_EVENTS) window[method](event, wake);
    document[method]('visibilitychange', wake);
};

export const onWake = (listener: () => void): (() => void) => {
    if (!listeners.size) toggleListeners(true);
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
        if (!listeners.size) toggleListeners(false);
    };
};
