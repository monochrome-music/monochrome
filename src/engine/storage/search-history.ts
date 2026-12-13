import { readJson, writeJson } from './local';

const KEY = 'search-history';
const LIMIT = 10;
const EMPTY: readonly string[] = [];

const listeners = new Set<() => void>();
let snapshot: readonly string[] = readJson<string[]>(KEY, []);

const commit = (next: readonly string[]): void => {
    snapshot = next.length ? next : EMPTY;
    writeJson(KEY, snapshot);
    listeners.forEach((listener) => listener());
};

export const getSearchHistory = (): readonly string[] => snapshot;

export const subscribeSearchHistory = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const addToSearchHistory = (query: string): void => {
    const trimmed = query.trim();
    if (trimmed) commit([trimmed, ...snapshot.filter((entry) => entry !== trimmed)].slice(0, LIMIT));
};

export const removeFromSearchHistory = (query: string): void => commit(snapshot.filter((entry) => entry !== query));

export const clearSearchHistory = (): void => commit(EMPTY);
