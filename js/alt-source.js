// Secondary playback sources. Each matches a catalog track by title, artist
// and duration on its own catalogue:
//   senl  - AAC up to 320 kbps
//   pooh  - lossless FLAC, via the unified /stream route

import { ensurePlaybackSession, withPlaybackSession } from './playback-session.js';

export const API_ROOT = 'https://search-api.monochrome.st';
export const ALT_SOURCE_BASE_URL = `${API_ROOT}/senl`;

// Codenames only; shown in the UI.
export const PLAYBACK_SOURCES = {
    primary: { name: 'default', detail: 'Lossless FLAC' },
    pooh: { name: 'pooh', detail: 'Lossless FLAC' },
    backup: { name: 'senl', detail: 'AAC up to 320 kbps' },
};

export const sourceKeyForProvider = (provider) =>
    provider === 'alt' ? 'backup' : provider === 'pooh' ? 'pooh' : 'primary';

const normalize = (value) =>
    String(value || '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/\s*[([].*?[)\]]\s*/g, ' ')
        .replace(/\s+-\s+.*$/, '')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();

const artistNames = (track) => {
    const list = Array.isArray(track?.artists) ? track.artists.map((a) => a?.name || a) : [];
    if (track?.artist?.name) list.unshift(track.artist.name);
    else if (typeof track?.artist === 'string') list.unshift(track.artist);
    return [...new Set(list.filter(Boolean).map(normalize))];
};

const durationSeconds = (track) => {
    const d = Number(track?.duration) || 0;
    return d > 10000 ? Math.round(d / 1000) : Math.round(d);
};

function score(track, candidate) {
    const title = normalize(track.title);
    const candTitle = normalize(candidate.title);
    if (!title || !candTitle) return -1;
    let s = 0;
    if (candTitle === title) s += 3;
    else if (candTitle.includes(title) || title.includes(candTitle)) s += 1;
    else return -1;

    const wanted = artistNames(track);
    const got = (candidate.artists || []).map((a) => normalize(a.name));
    if (wanted.length && got.length) {
        const overlap = wanted.some((w) => got.some((g) => g === w || g.includes(w) || w.includes(g)));
        if (!overlap) return -1;
        s += 2;
    }

    const want = durationSeconds(track);
    if (want && candidate.duration) {
        const diff = Math.abs(want - candidate.duration);
        if (diff > 5) return -1;
        s += diff <= 2 ? 2 : 1;
    }
    return s;
}

const pickBitrate = (streams, quality) => {
    const order = /LOW|NORMAL/i.test(String(quality || '')) ? ['160', '96', '320', '48'] : ['320', '160', '96', '48'];
    for (const kbps of order) {
        if (streams?.[kbps]) return { url: streams[kbps], kbps: Number(kbps) };
    }
    return null;
};

const cache = new Map();

export async function resolveAltStream(
    track,
    quality = 'HIGH',
    { baseUrl = ALT_SOURCE_BASE_URL, timeoutMs = 8000 } = {}
) {
    if (!track?.title) return null;
    await ensurePlaybackSession();
    const artists = artistNames(track);
    const key = `${normalize(track.title)}|${artists[0] || ''}|${durationSeconds(track)}`;
    if (cache.has(key)) {
        const hit = cache.get(key);
        return hit ? toStreamInfo(hit, quality) : null;
    }

    const query = [track.title, track.artist?.name || track.artists?.[0]?.name || ''].join(' ').trim();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let results = [];
    try {
        const res = await fetch(`${baseUrl}/search?q=${encodeURIComponent(query)}&limit=10`, {
            signal: controller.signal,
        });
        if (!res.ok) return null;
        results = (await res.json())?.results || [];
    } catch (e) {
        console.warn('[alt-source] lookup failed:', e);
        return null;
    } finally {
        clearTimeout(timer);
    }

    let best = null;
    let bestScore = 0;
    for (const candidate of results) {
        if (!candidate?.streams) continue;
        const s = score(track, candidate);
        if (s > bestScore) {
            best = candidate;
            bestScore = s;
        }
    }
    // Require a title match plus at least one of artist/duration agreeing.
    const match = bestScore >= 4 ? best : null;
    cache.set(key, match);
    return match ? toStreamInfo(match, quality) : null;
}

function toStreamInfo(match, quality) {
    const picked = pickBitrate(match.streams, quality);
    if (!picked) return null;
    return {
        url: withPlaybackSession(picked.url),
        provider: 'alt',
        playbackType: 'direct',
        mimeType: 'audio/mp4',
        codec: 'AAC',
        quality: picked.kbps >= 320 ? 'HIGH' : 'LOW',
        lossless: false,
        bitrateKbps: picked.kbps,
        rgInfo: null,
    };
}

const poohCache = new Map();

export async function resolvePoohStream(track, quality = 'LOSSLESS', { timeoutMs = 8000 } = {}) {
    if (!track?.title) return null;
    await ensurePlaybackSession();
    const artists = artistNames(track);
    const key = `${normalize(track.title)}|${artists[0] || ''}|${durationSeconds(track)}`;
    let match = poohCache.get(key);
    if (match === undefined) {
        const query = [track.title, track.artist?.name || track.artists?.[0]?.name || ''].join(' ').trim();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetch(`${API_ROOT}/search?q=${encodeURIComponent(query)}&providers=pooh&limit=10`, {
                signal: controller.signal,
            });
            if (!res.ok) return null;
            const results = (await res.json())?.tracks || [];
            let bestScore = 0;
            match = null;
            for (const candidate of results) {
                const s = score(track, candidate);
                if (s > bestScore) {
                    match = candidate;
                    bestScore = s;
                }
            }
            if (bestScore < 4) match = null;
        } catch (e) {
            console.warn('[pooh] lookup failed:', e);
            return null;
        } finally {
            clearTimeout(timer);
        }
        poohCache.set(key, match);
    }
    if (!match?.id) return null;
    const lossy = /LOW|NORMAL|HIGH/i.test(String(quality || '')) && !/LOSSLESS/i.test(String(quality || ''));
    const q = lossy ? (/LOW|NORMAL/i.test(quality) ? 'low' : 'high') : 'lossless';
    const url = `${API_ROOT}/stream/${encodeURIComponent(match.id)}?q=${q}`;
    return {
        url: withPlaybackSession(url),
        sourceUrl: url,
        provider: 'pooh',
        playbackType: 'direct',
        mimeType: q === 'lossless' ? 'audio/flac' : 'audio/mpeg',
        codec: q === 'lossless' ? 'flac' : 'mp3',
        quality: q === 'lossless' ? 'LOSSLESS' : 'HIGH',
        lossless: q === 'lossless' && match.lossless !== false,
        rgInfo: null,
    };
}
