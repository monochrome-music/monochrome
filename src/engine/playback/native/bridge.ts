type InvokeOptions = { headers?: Record<string, string> };

interface TauriInternals {
    invoke?: (cmd: string, args?: unknown, options?: InvokeOptions) => Promise<unknown>;
    transformCallback?: (callback: (raw: unknown) => void, once?: boolean) => number;
}

interface NativeWindow {
    __TAURI_INTERNALS__?: TauriInternals;
    __MONO_NATIVE_AUDIO__?: unknown;
}

export interface NativeOp {
    cmd: 'unload' | 'play' | 'pause' | 'seek' | 'set_deck' | 'main' | 'param';
    deck?: number;
    [key: string]: unknown;
}

export interface NativeChannel {
    id: number;
    toJSON(): string;
}

const internals = (): TauriInternals | null =>
    typeof window === 'undefined' ? null : ((window as NativeWindow).__TAURI_INTERNALS__ ?? null);

export const isNativeAudioHost = (): boolean => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    const tauri = internals();
    return (
        typeof tauri?.invoke === 'function' &&
        typeof tauri.transformCallback === 'function' &&
        !!(window as NativeWindow).__MONO_NATIVE_AUDIO__ &&
        /windows/i.test(navigator.userAgent)
    );
};

export const invoke = <T = unknown>(cmd: string, args?: unknown, options?: InvokeOptions): Promise<T> => {
    const tauri = internals();
    if (!tauri?.invoke) return Promise.reject(new Error('native audio unavailable'));
    return tauri.invoke(cmd, args, options) as Promise<T>;
};

let chain: Promise<unknown> = Promise.resolve();

export const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const next = chain.then(task);
    chain = next.catch(() => undefined);
    return next;
};

let batch: { ops: NativeOp[]; done: Promise<void>; resolve: () => void } | null = null;

export const flushOps = (): void => {
    const current = batch;
    batch = null;
    if (!current) return;
    if (!current.ops.length) return current.resolve();
    enqueue(() => invoke('audio_batch', { ops: current.ops })).then(current.resolve, (error: unknown) => {
        console.debug('[native-audio]', error);
        current.resolve();
    });
};

export const op = (operation: NativeOp): Promise<void> => {
    if (!batch) {
        let resolve: () => void = () => undefined;
        const done = new Promise<void>((settle) => {
            resolve = settle;
        });
        batch = { ops: [], done, resolve };
        queueMicrotask(flushOps);
    }
    batch.ops.push(operation);
    return batch.done;
};

export const createChannel = (onMessage: (message: unknown) => void): NativeChannel => {
    const tauri = internals();
    if (!tauri?.transformCallback) throw new Error('native audio unavailable');
    const pending = new Map<number, unknown>();
    let next = 0;
    const id = tauri.transformCallback((raw) => {
        if (!raw || typeof raw !== 'object' || 'end' in raw) return;
        const { index, message } = raw as { index?: unknown; message?: unknown };
        if (typeof index !== 'number') return;
        if (index !== next) {
            pending.set(index, message);
            return;
        }
        onMessage(message);
        next += 1;
        while (pending.has(next)) {
            const queued = pending.get(next);
            pending.delete(next);
            onMessage(queued);
            next += 1;
        }
    });
    return { id, toJSON: () => `__CHANNEL__:${id}` };
};
