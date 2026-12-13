const evictOldest = <K>(entries: Map<K, unknown>, max: number): void => {
    while (entries.size > max) {
        const oldest = entries.keys().next();
        if (oldest.done) break;
        entries.delete(oldest.value);
    }
};

export class LruCache<K, V> {
    private readonly entries = new Map<K, V>();

    constructor(private readonly max: number) {}

    get(key: K): V | undefined {
        const value = this.entries.get(key);
        if (value === undefined) return undefined;
        this.entries.delete(key);
        this.entries.set(key, value);
        return value;
    }

    has(key: K): boolean {
        return this.entries.has(key);
    }

    set(key: K, value: V): void {
        this.entries.delete(key);
        this.entries.set(key, value);
        evictOldest(this.entries, this.max);
    }

    delete(key: K): void {
        this.entries.delete(key);
    }

    clear(): void {
        this.entries.clear();
    }
}

interface PendingRequest {
    controller: AbortController;
    promise: Promise<unknown>;
    waiting: number;
}

const abortReason = (signal: AbortSignal): unknown => signal.reason ?? new DOMException('Aborted', 'AbortError');

export class RequestDeduper {
    private readonly pending = new Map<string, PendingRequest>();

    run<T>(key: string, request: (signal: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T> {
        if (signal?.aborted) return Promise.reject(abortReason(signal));
        const entry = this.pending.get(key) ?? this.start(key, request);
        entry.waiting++;
        const shared = entry.promise as Promise<T>;
        if (!signal) return shared;
        return new Promise<T>((resolve, reject) => {
            const onAbort = () => {
                reject(abortReason(signal));
                if (--entry.waiting > 0) return;
                if (this.pending.get(key) === entry) this.pending.delete(key);
                entry.controller.abort(signal.reason);
            };
            signal.addEventListener('abort', onAbort, { once: true });
            shared.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
        });
    }

    private start<T>(key: string, request: (signal: AbortSignal) => Promise<T>): PendingRequest {
        const controller = new AbortController();
        const entry: PendingRequest = { controller, promise: Promise.resolve(), waiting: 0 };
        entry.promise = request(controller.signal).finally(() => {
            if (this.pending.get(key) === entry) this.pending.delete(key);
        });
        entry.promise.catch(() => undefined);
        this.pending.set(key, entry);
        return entry;
    }
}

interface StoredEntry<V> {
    t: number;
    item: V;
}

export class PersistentCache<V> {
    private readonly entries: Map<string, StoredEntry<V>>;
    private saveTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(
        private readonly storageKey: string,
        private readonly ttlMs: number,
        private readonly max: number
    ) {
        this.entries = new Map(this.load());
    }

    private load(): [string, StoredEntry<V>][] {
        try {
            const raw = localStorage.getItem(this.storageKey);
            const parsed: unknown = raw ? JSON.parse(raw) : [];
            if (!Array.isArray(parsed)) return [];
            const now = Date.now();
            return (parsed as [string, StoredEntry<V>][]).filter(
                (entry) => Array.isArray(entry) && entry[1] && now - entry[1].t < this.ttlMs
            );
        } catch {
            return [];
        }
    }

    get(key: string): V | undefined {
        const entry = this.entries.get(key);
        if (!entry) return undefined;
        if (Date.now() - entry.t >= this.ttlMs) {
            this.entries.delete(key);
            return undefined;
        }
        return entry.item;
    }

    has(key: string): boolean {
        return this.get(key) !== undefined;
    }

    set(key: string, item: V): void {
        this.entries.delete(key);
        this.entries.set(key, { t: Date.now(), item });
        evictOldest(this.entries, this.max);
        this.scheduleSave();
    }

    delete(key: string): void {
        this.entries.delete(key);
    }

    async wrap(key: string, load: () => Promise<V>): Promise<V> {
        const hit = this.get(key);
        if (hit !== undefined) return hit;
        const item = await load();
        if (!(Array.isArray(item) && item.length === 0)) this.set(key, item);
        return item;
    }

    clear(): void {
        this.entries.clear();
        this.scheduleSave();
    }

    private scheduleSave(): void {
        if (this.saveTimer) return;
        this.saveTimer = setTimeout(() => {
            this.saveTimer = null;
            try {
                localStorage.setItem(this.storageKey, JSON.stringify([...this.entries]));
            } catch {
                try {
                    localStorage.removeItem(this.storageKey);
                } catch {
                    this.entries.clear();
                }
            }
        }, 2000);
    }
}
