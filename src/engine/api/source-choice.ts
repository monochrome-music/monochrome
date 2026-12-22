import { readJson, writeJson } from '@/engine/storage/local';
import type { Id } from '@/engine/types';
import { NoSourceError } from './errors';

export const SOURCE_KEYS = ['newapi', 'fallback', 'fallback2'] as const;

export type SourceKey = (typeof SOURCE_KEYS)[number];
export type StreamSource = SourceKey | 'auto';

type SongRef = { id: Id; title: string };
type FallbackListener = (song: SongRef, source: SourceKey) => void;

const KEY = 'song-sources';
const LIMIT = 2000;
const SUSPEND_MS = 10 * 60_000;

const listeners = new Set<() => void>();
const fallbackListeners = new Set<FallbackListener>();
const suspended = new Map<Id, number>();
const served = new Map<string, string>();

const isSource = (value: unknown): value is SourceKey => SOURCE_KEYS.some((key) => key === value);

const load = (): Map<Id, SourceKey> => {
    const stored = readJson<unknown>(KEY, null);
    if (!stored || typeof stored !== 'object') return new Map();
    return new Map(Object.entries(stored).filter((entry): entry is [Id, SourceKey] => isSource(entry[1])));
};

let choices: Map<Id, SourceKey> | null = null;

const all = (): Map<Id, SourceKey> => (choices ??= load());

const emit = (): void => listeners.forEach((listener) => listener());

export const subscribeSources = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const onSourceFallback = (listener: FallbackListener): (() => void) => {
    fallbackListeners.add(listener);
    return () => fallbackListeners.delete(listener);
};

export const chosenSource = (id: Id): SourceKey | null => all().get(id) ?? null;

export const activeSource = (id: Id): SourceKey | null => {
    const until = suspended.get(id);
    if (until !== undefined) {
        if (Date.now() < until) return null;
        suspended.delete(id);
    }
    return chosenSource(id);
};

export const setChosenSource = (id: Id, source: SourceKey | null): void => {
    const map = all();
    suspended.delete(id);
    map.delete(id);
    if (source) map.set(id, source);
    for (const key of map.keys()) {
        if (map.size <= LIMIT) break;
        map.delete(key);
    }
    try {
        writeJson(KEY, Object.fromEntries(map));
    } catch {
        emit();
        return;
    }
    emit();
};

export const suspendSource = (song: SongRef, source: SourceKey): void => {
    if (activeSource(song.id) !== source) return;
    suspended.set(song.id, Date.now() + SUSPEND_MS);
    fallbackListeners.forEach((listener) => listener(song, source));
    emit();
};

export const isRateLimit = (error: unknown): boolean =>
    error instanceof NoSourceError && error.message === 'Play failed: 429';

export const isCurrentSource = (id: Id, source: StreamSource | null): boolean =>
    source === null || source === (activeSource(id) ?? 'auto');

export const sourceScopedId = (id: Id, source: SourceKey | null): string => (source ? `${id}@${source}` : id);

export const noteServed = (id: Id, source: StreamSource, label: string): void => {
    const key = `${id}@${source}`;
    if (!label || served.get(key) === label) return;
    served.set(key, label);
    emit();
};

export const servedBySource = (id: Id, source: StreamSource): string | null => served.get(`${id}@${source}`) ?? null;
