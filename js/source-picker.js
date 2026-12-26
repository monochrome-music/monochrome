import { clearPlaybackSession, ensurePlaybackSession, withPlaybackSession } from './playback-session.js';
import { sourceLockSettings } from './storage.js';

export const API_ROOT = 'https://apiv2.monochrome.st';

const qualityParam = (quality) => {
    const q = String(quality || '').toUpperCase();
    if (q === 'LOW') return 'low';
    if (q === 'HIGH') return 'high';
    return 'lossless';
};

/** The id the backend knows this track by, or null for tracks outside the catalog. */
export function catalogId(id, track) {
    const raw = String(id ?? track?.id ?? '');
    const linked = track?.tracksTrackId || track?.recordingId;
    if (/^\d{17,20}$/.test(raw)) return raw;
    if (linked && /^\d{17,20}$/.test(String(linked))) return String(linked);
    const stripped = raw.replace(/^(?:tracks|mono):(?:track:)?/, '');
    if (/^\d{17,20}$/.test(stripped)) return stripped;
    if (/^(?:newapi|fallback2?|default|pooh|senl|x):[\w-]+$/.test(raw)) return raw;
    return null;
}

/** catalogId(), falling back to a metadata search for tracks outside the catalog. */
export async function resolveCatalogId(id, track, tracksStreamerAPI, quality) {
    const direct = catalogId(id, track);
    if (direct || !track) return direct;
    const found = await tracksStreamerAPI.resolveTrackStream(id, quality, { track }).catch(() => null);
    const match = String(found?.sourceUrl || found?.url || '').match(
        /\/(?:track|stream)\/(\d{17,20}|(?:newapi|fallback2?|x):[\w-]+)/
    );
    return match ? match[1] : null;
}

/** Builds a backend /listen URL and stream metadata for one playback or download attempt. */
export function listenStream(id, quality, { track = null, attempt = 0, failed = null } = {}) {
    const q = qualityParam(quality);
    const params = new URLSearchParams({ q });
    if (attempt) params.set('n', String(attempt));
    if (failed) params.set('failed', failed);
    const only = sourceLockSettings.get();
    if (only) params.set('only', only);
    const sourceUrl = `${API_ROOT}/listen/${encodeURIComponent(id)}?${params}`;
    const lossless = q === 'lossless';
    return {
        url: withPlaybackSession(sourceUrl),
        sourceUrl,
        listenId: id,
        attempt,
        qualityRequested: quality,
        playbackType: 'direct',
        quality: lossless ? 'LOSSLESS' : 'HIGH',
        rgInfo: track?.rgInfo || null,
        waveform: null,
    };
}

const MAX_RETRY_WAIT_MS = 30000;
const RATE_LIMIT_WAITS = 3;

function retryAfterMs(res) {
    const raw = res.headers.get('Retry-After');
    const sec = Number(raw);
    const ms = Number.isFinite(sec) ? sec * 1000 : Date.parse(raw) - Date.now();
    return Math.min(MAX_RETRY_WAIT_MS, Math.max(1000, Number.isFinite(ms) ? ms : 3000));
}

function sleep(ms, signal) {
    if (!ms || ms <= 0) return Promise.resolve();
    return new Promise((resolve, reject) => {
        const done = () => {
            signal?.removeEventListener('abort', onAbort);
            resolve();
        };
        const onAbort = () => {
            clearTimeout(id);
            reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
        };
        const id = setTimeout(done, ms);
        signal?.addEventListener('abort', onAbort, { once: true });
    });
}

/** Fetches a /listen stream across attempts, handling rate-limit waits, 401 session renewal, and backoff. */
export async function fetchListen(id, quality, { track = null, signal, from = 0, timeoutMs = 0, failed = null } = {}) {
    await ensurePlaybackSession();
    let last = null;
    let waits = 0;
    let renewed = false;
    for (let attempt = from; attempt < from + 4; attempt++) {
        if (attempt > from && last) await sleep(Math.min(4000, 750 * (attempt - from)), signal);
        const info = listenStream(id, quality, { track, attempt, failed });
        const timer = timeoutMs ? new AbortController() : null;
        const timeoutId = timer
            ? setTimeout(() => timer.abort(new DOMException('Timed out', 'TimeoutError')), timeoutMs)
            : 0;
        const attemptSignal = timer ? (signal ? AbortSignal.any([signal, timer.signal]) : timer.signal) : signal;
        try {
            const res = await fetch(info.url, { cache: 'no-store', signal: attemptSignal });
            clearTimeout(timeoutId);
            if (res.ok) return { response: res, info: { ...info, source: res.headers.get('X-Source') || null } };
            if (res.status === 404) break;
            if (res.status === 429 && waits < RATE_LIMIT_WAITS) {
                waits += 1;
                last = null;
                await sleep(retryAfterMs(res), signal);
                attempt -= 1;
                continue;
            }
            if (res.status === 401 && !renewed) {
                renewed = true;
                if (withPlaybackSession(info.url) === info.url) clearPlaybackSession();
                await ensurePlaybackSession();
                last = null;
                attempt -= 1;
                continue;
            }
            last = new Error(`Fetch failed: ${res.status}`);
        } catch (err) {
            clearTimeout(timeoutId);
            if (signal?.aborted) throw err;
            if (err?.name === 'AbortError' && !timer?.signal.aborted) throw err;
            last = err;
        }
    }
    throw last || Object.assign(new Error('This track is unavailable'), { code: 'NO_SOURCE' });
}

/** Opens an alternate stream lane when the primary download is slow. */
export async function fetchAlternate(info, { signal, timeoutMs = 15000 } = {}) {
    const url = new URL(withPlaybackSession(info.sourceUrl));
    url.searchParams.set('alt', '1');
    if (info.attempt) url.searchParams.set('n', String(info.attempt));
    const timer = new AbortController();
    const timeoutId = setTimeout(() => timer.abort(new DOMException('Timed out', 'TimeoutError')), timeoutMs);
    try {
        const res = await fetch(url, {
            cache: 'no-store',
            signal: signal ? AbortSignal.any([signal, timer.signal]) : timer.signal,
        });
        return res.ok ? res : null;
    } finally {
        clearTimeout(timeoutId);
    }
}
