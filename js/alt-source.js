// Backup catalogue used when a track's primary stream can't be played.
// Matches by title, artist and duration, then streams lossy AAC.

import { ensurePlaybackSession, withPlaybackSession } from './playback-session.js';

export const ALT_SOURCE_BASE_URL = 'https://search-api.monochrome.st/senl';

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
