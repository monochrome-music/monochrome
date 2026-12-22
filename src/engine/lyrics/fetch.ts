import type { Track } from '../types';
import { LruCache } from '../api/cache';
import type { RequestOptions } from '../api/http';
import { isAbortError } from '@/lib/async';
import { applyProviderPrefs, hasCustomProviders, LYRICS_PROVIDERS, providerOf, providerPrefsKey } from './providers';
import { fetchLyricsLrc, fetchLyricSources, trackLookup, type LyricsLookup } from './remote';
import type { LyricsData } from './types';
import { sourceText, wordSyncedTtml } from './wire';

const LRCLIB_URL = 'https://lrclib.net/api/get';
const PROVIDER = 'LRCLIB';

interface LrclibResponse {
    syncedLyrics?: string | null;
    plainLyrics?: string | null;
}

const cache = new LruCache<string, LyricsData>(200);

const lookupParams = (track: Track): URLSearchParams | null => {
    const artist = track.artists.length ? track.artists.map((a) => a.name).join(', ') : track.artist.name;
    if (!track.title || !artist) return null;
    const params = new URLSearchParams({ track_name: track.title, artist_name: artist });
    if (track.album?.title) params.append('album_name', track.album.title);
    if (track.duration) params.append('duration', String(Math.round(track.duration)));
    return params;
};

const fetchChosen = async (track: Track, lookup: LyricsLookup, signal?: AbortSignal): Promise<LyricsData | null> => {
    const sources = applyProviderPrefs((await fetchLyricSources(lookup, true, signal))?.sources ?? []);
    let best: LyricsData | null = null;
    for (const source of sources) {
        const text = sourceText(source);
        if (!text) continue;
        const ttml = wordSyncedTtml(source, track);
        const found = { ...text, provider: LYRICS_PROVIDERS[providerOf(source.source)], ttml };
        if (ttml) return found;
        if (!best || (found.synced && !best.synced)) best = found;
    }
    return best;
};

const fetchWordTtml = async (track: Track, lookup: LyricsLookup, signal?: AbortSignal): Promise<string | null> => {
    const sources = (await fetchLyricSources(lookup, false, signal))?.sources ?? [];
    for (const source of sources) {
        const ttml = wordSyncedTtml(source, track);
        if (ttml) return ttml;
    }
    return null;
};

export const fetchLyrics = async (track: Track, { signal }: RequestOptions = {}): Promise<LyricsData | null> => {
    const key = `${track.id}:${providerPrefsKey()}`;
    const cached = cache.get(key);
    if (cached) return cached;
    const lookup = trackLookup(track);
    if (hasCustomProviders()) {
        const chosen = lookup ? await fetchChosen(track, lookup, signal) : null;
        if (chosen) cache.set(key, chosen);
        return chosen;
    }
    const [remote, ttml] = lookup
        ? await Promise.all([fetchLyricsLrc(lookup, signal), fetchWordTtml(track, lookup, signal)])
        : [null, null];
    if (remote) {
        if (!remote.synced && !remote.plain && !ttml) return null;
        const lyrics: LyricsData = {
            synced: remote.synced,
            plain: remote.plain,
            provider: remote.provider ?? PROVIDER,
            ttml,
        };
        cache.set(key, lyrics);
        return lyrics;
    }
    const params = lookupParams(track);
    if (!params) return null;
    try {
        const response = await fetch(`${LRCLIB_URL}?${params}`, { signal });
        if (!response.ok) return null;
        const data = (await response.json()) as LrclibResponse;
        if (!data.syncedLyrics && !data.plainLyrics) return null;
        const lyrics: LyricsData = {
            synced: data.syncedLyrics || null,
            plain: data.plainLyrics || null,
            provider: PROVIDER,
        };
        cache.set(key, lyrics);
        return lyrics;
    } catch (error) {
        if (isAbortError(error)) throw error;
        return null;
    }
};

export const embeddedLyricsText = (lyrics: LyricsData | null | undefined): string | null =>
    lyrics?.synced || lyrics?.plain || null;
