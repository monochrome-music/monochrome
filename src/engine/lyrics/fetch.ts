import type { Track } from '../types';
import { LruCache } from '../api/cache';
import type { RequestOptions } from '../api/http';
import { isAbortError } from '@/lib/async';
import { fetchLyricsLrc, trackLookup } from './remote';
import type { LyricsData } from './types';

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

export const fetchLyrics = async (track: Track, { signal }: RequestOptions = {}): Promise<LyricsData | null> => {
    const cached = cache.get(track.id);
    if (cached) return cached;
    const lookup = trackLookup(track);
    const remote = lookup ? await fetchLyricsLrc(lookup, signal) : null;
    if (remote) {
        if (!remote.synced && !remote.plain) return null;
        const lyrics: LyricsData = {
            synced: remote.synced,
            plain: remote.plain,
            provider: remote.provider ?? PROVIDER,
        };
        cache.set(track.id, lyrics);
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
        cache.set(track.id, lyrics);
        return lyrics;
    } catch (error) {
        if (isAbortError(error)) throw error;
        return null;
    }
};

export const embeddedLyricsText = (lyrics: LyricsData | null | undefined): string | null =>
    lyrics?.synced || lyrics?.plain || null;
