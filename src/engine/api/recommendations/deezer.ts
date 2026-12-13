import { runPool } from '@/lib/async';
import { LruCache, RequestDeduper } from '../cache';
import type { RequestOptions } from '../http';

const DEEZER_API = 'https://api.deezer.com';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const JSONP_TIMEOUT_MS = 10_000;
const PROXY_KEY = 'deezer-proxy-url';

export interface DzArtist {
    id: number;
    name: string;
}

export interface DzTrack {
    id: number;
    title: string;
    title_short?: string;
    duration?: number;
    isrc?: string;
    artist?: DzArtist;
}

export interface DzAlbum {
    id: number;
    title: string;
    record_type?: string;
    release_date?: string;
    fans?: number;
    artist?: DzArtist;
}

interface DzList<T> {
    data?: T[];
}

interface DzError {
    error?: { message?: string };
}

const cache = new LruCache<string, { at: number; data: unknown }>(500);
const deduper = new RequestDeduper();

const proxyBase = (): string => {
    return (localStorage.getItem(PROXY_KEY) || String(import.meta.env.VITE_DEEZER_PROXY ?? '')).replace(/\/+$/, '');
};

let jsonpSeq = 0;

const jsonp = (url: string, signal: AbortSignal): Promise<unknown> =>
    new Promise((resolve, reject) => {
        const name = `__dz_cb_${Date.now().toString(36)}_${jsonpSeq++}`;
        const script = document.createElement('script');
        const cleanup = () => {
            clearTimeout(timer);
            signal.removeEventListener('abort', onAbort);
            Reflect.deleteProperty(window, name);
            script.remove();
        };
        const onAbort = () => {
            cleanup();
            reject(signal.reason);
        };
        signal.addEventListener('abort', onAbort, { once: true });
        const timer = setTimeout(() => {
            cleanup();
            reject(new Error('Deezer request timed out'));
        }, JSONP_TIMEOUT_MS);
        Reflect.set(window, name, (data: unknown) => {
            cleanup();
            resolve(data);
        });
        script.onerror = () => {
            cleanup();
            reject(new Error('Deezer request failed'));
        };
        script.src = `${url}${url.includes('?') ? '&' : '?'}output=jsonp&callback=${name}`;
        document.head.appendChild(script);
    });

const load = async (path: string, signal: AbortSignal): Promise<unknown> => {
    const base = proxyBase();
    let data: unknown;
    if (base) {
        const response = await fetch(`${base}${path}`, { signal });
        if (!response.ok) throw new Error(`Deezer proxy ${response.status}`);
        data = await response.json();
    } else {
        data = await jsonp(`${DEEZER_API}${path}`, signal);
    }
    const error = (data as DzError | null)?.error;
    if (error) throw new Error(error.message || 'Deezer error');
    cache.set(path, { at: Date.now(), data });
    return data;
};

export const dz = async <T>(path: string, { signal }: RequestOptions = {}): Promise<T> => {
    const hit = cache.get(path);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data as T;
    return (await deduper.run(path, (shared) => load(path, shared), signal)) as T;
};

export const dzList = async <T>(path: string, options: RequestOptions = {}): Promise<T[]> =>
    (await dz<DzList<T>>(path, options).catch(() => null))?.data ?? [];

export const forgetDz = (path: string): void => cache.delete(path);

export const settledPool = <T, R>(items: readonly T[], concurrency: number, worker: (item: T) => Promise<R | null>) =>
    runPool(items, concurrency, async (item) => {
        try {
            return await worker(item);
        } catch {
            return null;
        }
    });

export const interleave = <T>(lists: T[][]): T[] => {
    const out: T[] = [];
    const max = Math.max(0, ...lists.map((l) => l.length));
    for (let i = 0; i < max; i++) {
        for (const list of lists) {
            const item = list[i];
            if (item) out.push(item);
        }
    }
    return out;
};

export const uniqueBy = <T>(items: (T | null)[], key: (item: T) => string, limit: number): T[] => {
    const seen = new Set<string>();
    const out: T[] = [];
    for (const item of items) {
        if (!item || seen.has(key(item))) continue;
        seen.add(key(item));
        out.push(item);
        if (out.length >= limit) break;
    }
    return out;
};
