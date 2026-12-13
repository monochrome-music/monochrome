import type { ListenDescriptor, Quality } from '../types';
import { getSetting } from '../storage/settings';
import { SETTINGS } from '../storage/settings-schema';
import { delay, isAbortError } from '@/lib/async';
import { NoSourceError } from './errors';
import { API_ROOT, type RequestOptions } from './http';
import { clearPlaybackSession, ensurePlaybackSession, withPlaybackSession } from './session';

const MAX_ATTEMPTS = 4;
const RATE_LIMIT_WAITS = 6;

const qualityParam = (quality: Quality): 'low' | 'high' | 'lossless' => {
    const q = String(quality || '').toUpperCase();
    if (q === 'LOW') return 'low';
    if (q === 'HIGH') return 'high';
    return 'lossless';
};

export interface ListenOptions {
    attempt?: number;
    failed?: string | null;
}

export const listenDescriptor = (
    id: string,
    quality: Quality,
    { attempt = 0, failed = null }: ListenOptions = {}
): ListenDescriptor => {
    const q = qualityParam(quality);
    const params = new URLSearchParams({ q });
    if (attempt) params.set('n', String(attempt));
    if (failed) params.set('failed', failed);
    const only = getSetting(SETTINGS.sourceLock);
    if (only) params.set('only', only);
    const sourceUrl = `${API_ROOT}/listen/${encodeURIComponent(id)}?${params}`;
    return {
        url: withPlaybackSession(sourceUrl),
        sourceUrl,
        listenId: id,
        attempt,
        qualityRequested: quality,
        quality: q === 'lossless' ? 'LOSSLESS' : 'HIGH',
        playbackType: 'direct',
    };
};

export const alternateListenUrl = (descriptor: ListenDescriptor): string => {
    const url = new URL(withPlaybackSession(descriptor.sourceUrl));
    url.searchParams.set('alt', '1');
    if (descriptor.attempt) url.searchParams.set('n', String(descriptor.attempt));
    return url.toString();
};

export interface ListenResponse {
    response: Response;
    descriptor: ListenDescriptor;
    source: string | null;
}

interface FetchListenOptions extends RequestOptions {
    from?: number;
    failed?: string | null;
    timeoutMs?: number;
}

const retryAfterMs = (response: Response): number => {
    const seconds = Number(response.headers.get('Retry-After'));
    return Math.min(Number.isFinite(seconds) && seconds > 0 ? seconds : 5, 60) * 1000;
};

const backoffMs = (step: number): number => Math.min(4000, 750 * step);

export const requestListen = async (
    url: string,
    signal: AbortSignal | undefined,
    timeoutMs: number
): Promise<Response> => {
    if (!timeoutMs) return fetch(url, { cache: 'no-store', signal });
    const timer = new AbortController();
    const id = setTimeout(() => timer.abort(new DOMException('Timed out', 'TimeoutError')), timeoutMs);
    try {
        return await fetch(url, {
            cache: 'no-store',
            signal: signal ? AbortSignal.any([signal, timer.signal]) : timer.signal,
        });
    } catch (error) {
        if (timer.signal.aborted && !signal?.aborted) throw timer.signal.reason;
        throw error;
    } finally {
        clearTimeout(id);
    }
};

const renewSession = async (url: string): Promise<void> => {
    if (withPlaybackSession(url) === url) clearPlaybackSession();
    await ensurePlaybackSession();
};

export const fetchListen = async (
    id: string,
    quality: Quality,
    { signal, from = 0, failed = null, timeoutMs = 0 }: FetchListenOptions = {}
): Promise<ListenResponse> => {
    await ensurePlaybackSession();
    let last: unknown = null;
    let waits = 0;
    let renewed = false;
    for (let attempt = from; attempt < from + MAX_ATTEMPTS; attempt++) {
        if (attempt > from && last) await delay(backoffMs(attempt - from), signal);
        const descriptor = listenDescriptor(id, quality, { attempt, failed });
        try {
            const response = await requestListen(descriptor.url, signal, timeoutMs);
            if (response.ok) return { response, descriptor, source: response.headers.get('X-Source') };
            if (response.status === 404) break;
            if (response.status === 429 && waits < RATE_LIMIT_WAITS) {
                waits += 1;
                last = null;
                await delay(retryAfterMs(response), signal);
                attempt -= 1;
                continue;
            }
            if (response.status === 401 && !renewed) {
                renewed = true;
                last = null;
                await renewSession(descriptor.url);
                attempt -= 1;
                continue;
            }
            last = new NoSourceError(`Fetch failed: ${response.status}`);
        } catch (error) {
            if (signal?.aborted || isAbortError(error)) throw error;
            last = error;
        }
    }
    throw last ?? new NoSourceError();
};
