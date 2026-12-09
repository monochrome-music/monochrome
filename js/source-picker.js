// The backend picks the source for every stream (GET /play/{id}) and learns from
// how playback went (POST /play/{id}/report). The client only shows which
// source it got; there is no client-side choice.

import { ensurePlaybackSession, withPlaybackSession } from './playback-session.js';

export const API_ROOT = 'https://search-api.monochrome.st';

const CODEC = {
    flac: { codec: 'flac', mimeType: 'audio/flac' },
    mp3: { codec: 'mp3', mimeType: 'audio/mpeg' },
    m4a: { codec: 'AAC', mimeType: 'audio/mp4' },
    ogg: { codec: 'ogg', mimeType: 'audio/ogg' },
};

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
    if (/^(?:newapi|fallback2?|default|pooh|senl):[\w-]+$/.test(raw)) return raw;
    return null;
}

/** catalogId(), falling back to a metadata search for tracks outside the catalog. */
export async function resolveCatalogId(id, track, tracksStreamerAPI, quality) {
    const direct = catalogId(id, track);
    if (direct || !track) return direct;
    const found = await tracksStreamerAPI.resolveTrackStream(id, quality, { track }).catch(() => null);
    const match = String(found?.sourceUrl || found?.url || '').match(
        /\/track\/(\d{17,20}|(?:newapi|fallback2?):[\w-]+)/
    );
    return match ? match[1] : null;
}

/**
 * Asks the backend for the best stream for this track right now.
 * `exclude` lists sources that already failed for it. Resolves to null when no
 * source has the track; throws when the picker itself can't be reached.
 */
export async function pickStream(id, quality, { track = null, exclude = [] } = {}) {
    await ensurePlaybackSession();
    const params = new URLSearchParams({ q: qualityParam(quality) });
    if (exclude.length) params.set('exclude', [...new Set(exclude)].join(','));
    const requestedAt = performance.now();
    const res = await fetch(withPlaybackSession(`${API_ROOT}/play/${encodeURIComponent(id)}?${params}`));
    if (res.status === 404) return null;
    if (!res.ok) {
        const err = new Error(`source picker returned ${res.status}`);
        err.status = res.status;
        throw err;
    }
    const pick = await res.json();
    const sourceUrl = `${API_ROOT}${pick.url}`;
    const format = CODEC[pick.format] || {};
    const lossless = pick.lossless ?? qualityParam(quality) === 'lossless';
    return {
        url: withPlaybackSession(sourceUrl),
        sourceUrl,
        provider: pick.source,
        source: pick.source,
        pickId: id,
        excluded: [...exclude],
        requestedAt,
        qualityRequested: quality,
        playbackType: 'direct',
        codec: format.codec || (lossless ? 'flac' : undefined),
        mimeType: format.mimeType || (lossless ? 'audio/flac' : undefined),
        quality: lossless ? 'LOSSLESS' : 'HIGH',
        lossless,
        bitrateKbps: lossless ? null : pick.bitrate || null,
        rgInfo: track?.rgInfo || null,
        waveform: null,
    };
}

/** Tells the picker how a stream it chose actually played. Fire and forget. */
export function reportPlayback(streamInfo, ok, extra = {}) {
    if (!streamInfo?.pickId || !streamInfo.source) return;
    if (ok && streamInfo.reported) return;
    if (ok) streamInfo.reported = true;
    const body = JSON.stringify({
        source: streamInfo.source,
        ok,
        q: qualityParam(streamInfo.qualityRequested),
        ...extra,
    });
    const url = withPlaybackSession(`${API_ROOT}/play/${encodeURIComponent(streamInfo.pickId)}/report`);
    // text/plain keeps this a simple request (no CORS preflight).
    fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'text/plain' }, keepalive: true }).catch(() => {});
}
