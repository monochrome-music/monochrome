import type { ListenDescriptor, Quality } from '../types';
import { getSetting } from '../storage/settings';
import { SETTINGS } from '../storage/settings-schema';
import { delay, isAbortError } from '@/lib/async';
import { NoSourceError } from './errors';
import { API_ROOT, type RequestOptions } from './http';
import type { SourceKey } from './source-choice';
import { clearPlaybackSession, ensurePlaybackSession, withPlaybackSession } from './session';

const MAX_ATTEMPTS = 3;
const RATE_LIMIT_WAITS = 6;
const NETWORK_RETRIES = 2;

export const PLAY_ROOT = `${API_ROOT}/v2/play`;
const REPORT_ROOT = `${API_ROOT}/v2/report`;

const qualityParam = (quality: Quality): 'low' | 'high' | 'lossless' => {
    const q = String(quality || '').toUpperCase();
    if (q === 'LOW') return 'low';
    if (q === 'HIGH') return 'high';
    return 'lossless';
};

interface PlayReply {
    url?: unknown;
    rid?: unknown;
    quality?: unknown;
    lossless?: unknown;
    source?: unknown;
}

export interface ListenOptions extends RequestOptions {
    attempt?: number;
    failed?: string | null;
    only?: SourceKey | null;
}

export const playUrl = (
    id: string,
    quality: Quality,
    failed: string | null = null,
    choice: SourceKey | null = null
): string => {
    const params = new URLSearchParams({ q: qualityParam(quality) });
    if (failed) params.set('failed', failed);
    const only = choice ?? getSetting(SETTINGS.sourceLock);
    if (only) params.set('only', only);
    return `${PLAY_ROOT}/${encodeURIComponent(id)}?${params}`;
};

const retryAfterMs = (response: Response): number => {
    const seconds = Number(response.headers.get('Retry-After'));
    return Math.min(Number.isFinite(seconds) && seconds > 0 ? seconds : 5, 60) * 1000;
};

const backoffMs = (step: number): number => Math.min(4000, 750 * step);

const rateLimitMs = (response: Response, step: number): number =>
    Math.max(retryAfterMs(response), Math.min(8000, 500 * 2 ** step) * (0.75 + Math.random() * 0.5));

const renewSession = async (url: string): Promise<void> => {
    if (withPlaybackSession(url) === url) clearPlaybackSession();
    await ensurePlaybackSession(true);
};

const servedQuality = (reply: PlayReply, requested: Quality): Quality => {
    if (reply.lossless === true || reply.quality === 'lossless') return 'LOSSLESS';
    if (reply.quality === 'low') return 'LOW';
    if (reply.quality === 'high' || reply.lossless === false) return 'HIGH';
    return requested;
};

export const requestPlay = async (
    id: string,
    quality: Quality,
    { attempt = 0, failed = null, only = null, signal }: ListenOptions = {}
): Promise<ListenDescriptor> => {
    await ensurePlaybackSession();
    const sourceUrl = playUrl(id, quality, failed, only);
    let waits = 0;
    let renewed = false;
    let network = 0;
    for (;;) {
        let response: Response;
        try {
            response = await fetch(withPlaybackSession(sourceUrl), {
                cache: 'no-store',
                ...(signal ? { signal } : {}),
            });
        } catch (error) {
            if (signal?.aborted || isAbortError(error) || network >= NETWORK_RETRIES) throw error;
            network += 1;
            await delay(backoffMs(network), signal);
            continue;
        }
        if (response.ok) {
            const reply = (await response.json()) as PlayReply;
            const url = typeof reply.url === 'string' ? reply.url : '';
            if (!url) throw new NoSourceError();
            return {
                url,
                sourceUrl: url,
                listenId: id,
                attempt,
                rid: typeof reply.rid === 'string' ? reply.rid : null,
                source: typeof reply.source === 'string' ? reply.source : null,
                only,
                qualityRequested: quality,
                quality: servedQuality(reply, quality),
                playbackType: 'direct',
            };
        }
        if (response.status === 404) throw new NoSourceError();
        if (response.status === 429 && waits < RATE_LIMIT_WAITS) {
            await delay(rateLimitMs(response, waits), signal);
            waits += 1;
            continue;
        }
        if (response.status === 401 && !renewed) {
            renewed = true;
            await renewSession(sourceUrl);
            continue;
        }
        if (response.status >= 500 && network < NETWORK_RETRIES) {
            network += 1;
            await delay(backoffMs(network), signal);
            continue;
        }
        throw new NoSourceError(`Play failed: ${response.status}`);
    }
};

export const reportPlay = (
    rid: string | null | undefined,
    outcome: { ok: boolean; ms?: number; lossless?: boolean }
): void => {
    if (!rid) return;
    try {
        void fetch(`${REPORT_ROOT}/${encodeURIComponent(rid)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ ok: outcome.ok, ms: Math.round(outcome.ms ?? 0), lossless: !!outcome.lossless }),
            keepalive: true,
        }).catch(() => undefined);
    } catch {
        return;
    }
};

export interface ListenResponse {
    response: Response;
    descriptor: ListenDescriptor;
    source: string | null;
}

interface FetchListenOptions extends RequestOptions {
    from?: number;
    failed?: string | null;
    only?: SourceKey | null;
    timeoutMs?: number;
}

export const requestListen = async (
    url: string,
    signal: AbortSignal | undefined,
    timeoutMs: number
): Promise<Response> => {
    if (!timeoutMs) return fetch(url, { cache: 'no-store', ...(signal ? { signal } : {}) });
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

export const fetchListen = async (
    id: string,
    quality: Quality,
    { signal, from = 0, failed = null, only = null, timeoutMs = 0 }: FetchListenOptions = {}
): Promise<ListenResponse> => {
    let last: unknown = null;
    let previous = failed;
    for (let attempt = from; attempt < from + MAX_ATTEMPTS; attempt++) {
        const descriptor = await requestPlay(id, quality, {
            attempt,
            failed: previous,
            only,
            ...(signal ? { signal } : {}),
        });
        const started = Date.now();
        try {
            const response = await requestListen(descriptor.url, signal, timeoutMs);
            if (response.ok) {
                reportPlay(descriptor.rid, {
                    ok: true,
                    ms: Date.now() - started,
                    lossless: descriptor.quality === 'LOSSLESS',
                });
                return { response, descriptor, source: response.headers.get('X-Source') ?? descriptor.source ?? null };
            }
            last = new NoSourceError(`Fetch failed: ${response.status}`);
        } catch (error) {
            if (signal?.aborted || isAbortError(error)) throw error;
            last = error;
        }
        previous = descriptor.rid ?? previous;
    }
    throw last ?? new NoSourceError();
};

export const fetchAlternate = async (
    descriptor: ListenDescriptor,
    signal: AbortSignal | undefined,
    timeoutMs: number
): Promise<Response | null> => {
    const alternate = await requestPlay(descriptor.listenId, descriptor.qualityRequested, {
        attempt: descriptor.attempt,
        failed: descriptor.rid ?? null,
        only: descriptor.only,
        ...(signal ? { signal } : {}),
    });
    if (descriptor.quality === 'LOSSLESS' && alternate.quality !== 'LOSSLESS') return null;
    const response = await requestListen(alternate.url, signal, timeoutMs);
    return response.ok ? response : null;
};
