import { useCallback, useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import { isAbortError } from '@/lib/async';
import { toError } from '@/lib/error';

interface QueryState<T> {
    data: T | undefined;
    error: Error | null;
    loading: boolean;
}

export interface QueryResult<T> extends QueryState<T> {
    reload: () => void;
}

type QueryFetcher<T> = (signal: AbortSignal) => Promise<T>;

const MAX_ENTRIES = 200;
const IDLE: QueryState<never> = { data: undefined, error: null, loading: false };
const LOADING: QueryState<never> = { data: undefined, error: null, loading: true };

const entries = new Map<string, QueryState<unknown>>();
const requests = new Map<string, AbortController>();
const listeners = new Map<string, Set<() => void>>();
const users = new Map<string, number>();

const emit = (key: string, state: QueryState<unknown> | null) => {
    entries.delete(key);
    if (state) entries.set(key, state);
    listeners.get(key)?.forEach((listener) => listener());
};

const prune = () => {
    for (const key of entries.keys()) {
        if (entries.size <= MAX_ENTRIES) return;
        if (!users.get(key)) entries.delete(key);
    }
};

const start = <T>(key: string, fetcher: QueryFetcher<T>) => {
    requests.get(key)?.abort();
    const controller = new AbortController();
    requests.set(key, controller);
    const previous = entries.get(key)?.data;
    emit(key, { data: previous, error: null, loading: true });
    fetcher(controller.signal).then(
        (data) => {
            if (controller.signal.aborted) return;
            requests.delete(key);
            emit(key, { data, error: null, loading: false });
            prune();
        },
        (error: unknown) => {
            if (controller.signal.aborted || isAbortError(error)) return;
            requests.delete(key);
            emit(key, { data: previous, error: toError(error), loading: false });
        }
    );
};

const subscribe = (key: string | null, listener: () => void) => {
    if (key === null) return () => undefined;
    const set = listeners.get(key) ?? new Set();
    set.add(listener);
    listeners.set(key, set);
    return () => {
        set.delete(listener);
        if (!set.size) listeners.delete(key);
    };
};

export const invalidateQuery = (key: string): void => {
    if (!users.get(key)) emit(key, null);
};

export const clearQueries = (): void => {
    for (const key of [...entries.keys()]) invalidateQuery(key);
};

export function useQuery<T>(key: string | null, fetcher: QueryFetcher<T>): QueryResult<T> {
    const state = useSyncExternalStore(
        useCallback((listener: () => void) => subscribe(key, listener), [key]),
        () => (key === null ? IDLE : (entries.get(key) ?? LOADING))
    ) as QueryState<T>;
    const run = useEffectEvent((target: string) => start(target, fetcher));

    useEffect(() => {
        if (key === null) return;
        users.set(key, (users.get(key) ?? 0) + 1);
        const entry = entries.get(key);
        if (!requests.has(key) && (!entry || entry.error)) run(key);
        return () => {
            const remaining = (users.get(key) ?? 1) - 1;
            if (remaining > 0) {
                users.set(key, remaining);
                return;
            }
            users.delete(key);
            const request = requests.get(key);
            if (!request) return;
            request.abort();
            requests.delete(key);
            emit(key, null);
        };
    }, [key]);

    const reload = () => {
        if (key !== null) start(key, fetcher);
    };

    return { ...state, reload };
}
