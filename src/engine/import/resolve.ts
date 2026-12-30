import { ApiError } from '../api/errors';
import { delay, isAbortError, runPool } from '@/lib/async';
import type { ImportSearch } from './search';

const CONCURRENCY = 8;
const MAX_RETRIES = 5;
const MAX_BACKOFF_MS = 30_000;
const DEFAULT_RETRY_MS = 1500;
const GIVE_UP_AFTER = 24;

export type Resolved<R> = { ok: true; value: R | null } | { ok: false };

interface ResolveOptions<T> {
    keyOf: (item: T) => string;
    signal?: AbortSignal;
    onStart?: (item: T, done: number) => void;
}

const isTransient = (error: unknown): boolean =>
    error instanceof ApiError ? error.status === 429 || error.status >= 500 : error instanceof TypeError;

export const patientSearch = (search: ImportSearch, retryMs = DEFAULT_RETRY_MS): ImportSearch => {
    let resumeAt = 0;
    const patiently =
        <R>(run: (query: string, signal?: AbortSignal) => Promise<R>) =>
        async (query: string, signal?: AbortSignal): Promise<R> => {
            for (let attempt = 0; ; attempt++) {
                for (let wait = resumeAt - Date.now(); wait > 0; wait = resumeAt - Date.now())
                    await delay(wait, signal);
                signal?.throwIfAborted();
                try {
                    return await run(query, signal);
                } catch (error) {
                    if (isAbortError(error) || !isTransient(error) || attempt >= MAX_RETRIES) throw error;
                    const backoff = Math.min(MAX_BACKOFF_MS, retryMs * 2 ** attempt);
                    resumeAt = Math.max(resumeAt, Date.now() + backoff);
                }
            }
        };
    return {
        tracks: patiently((query, signal) => search.tracks(query, signal)),
        albums: patiently((query, signal) => search.albums(query, signal)),
        artists: patiently((query, signal) => search.artists(query, signal)),
        albumTracks: patiently((id, signal) => search.albumTracks(id, signal)),
    };
};

export const resolveAll = async <T, R>(
    items: readonly T[],
    find: (item: T) => Promise<R | null>,
    { keyOf, signal, onStart }: ResolveOptions<T>
): Promise<Resolved<R>[]> => {
    const lookups = new Map<string, Promise<R | null>>();
    let done = 0;
    let failuresInARow = 0;
    let fatal: Error | null = null;
    return runPool(items, CONCURRENCY, async (item): Promise<Resolved<R>> => {
        if (fatal) throw fatal;
        signal?.throwIfAborted();
        onStart?.(item, done);
        const key = keyOf(item);
        const lookup = lookups.get(key) ?? find(item);
        lookups.set(key, lookup);
        try {
            const value = await lookup;
            failuresInARow = 0;
            return { ok: true, value };
        } catch (error) {
            if (isAbortError(error) || signal?.aborted) throw error;
            failuresInARow += 1;
            if (failuresInARow >= Math.min(GIVE_UP_AFTER, items.length)) {
                fatal = error instanceof Error ? error : new Error(String(error));
                throw fatal;
            }
            return { ok: false };
        } finally {
            done += 1;
        }
    });
};
