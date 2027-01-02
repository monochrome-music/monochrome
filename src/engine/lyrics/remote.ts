import { API_ROOT, MUSIC_ROOT } from '../api/http';
import { ensurePlaybackSession, withPlaybackSession } from '../api/session';
import type { Track } from '../types';

export type WireKind = 'ttml' | 'lrcred' | 'kpoe' | 'lrc' | 'plain';

export interface WireSource {
    source: string;
    kind: WireKind;
    body: unknown;
    timing: number;
    byModel?: boolean;
    isrc?: string;
    extra?: Record<string, unknown>;
}

export interface WireLyrics {
    sources: WireSource[];
    complete: boolean;
}

export interface WireLrc {
    synced: string | null;
    plain: string | null;
    provider: string | null;
}

export interface LyricsLookup {
    title: string;
    artist: string;
    album?: string;
    durationSecs?: number;
    isrc?: string;
}

export const trackLookup = (track: Track): LyricsLookup | null => {
    const artist = track.artists.length ? track.artists.map((a) => a.name).join(', ') : track.artist.name;
    if (!track.title || !artist) return null;
    return {
        title: track.title,
        artist,
        album: track.album?.title,
        durationSecs: track.duration,
        isrc: track.isrc ?? undefined,
    };
};

const params = (lookup: LyricsLookup, extra: Record<string, string>): URLSearchParams => {
    const q = new URLSearchParams({ title: lookup.title, artist: lookup.artist, ...extra });
    if (lookup.album) q.set('album', lookup.album);
    if (lookup.durationSecs) q.set('duration', String(Math.round(lookup.durationSecs)));
    if (lookup.isrc) q.set('isrc', lookup.isrc);
    return q;
};

const request = async <T>(
    lookup: LyricsLookup,
    extra: Record<string, string>,
    signal?: AbortSignal
): Promise<T | null> => {
    // While another server stands in, ours can't take the check, so nobody should be asked to do one.
    if (MUSIC_ROOT.startsWith(API_ROOT)) await ensurePlaybackSession().catch(() => null);
    const unsigned = `${API_ROOT}/v2/lyrics?${params(lookup, extra)}`;
    const url = withPlaybackSession(unsigned);
    if (url === unsigned) return null;
    try {
        const response = await fetch(url, { signal, credentials: 'omit' });
        if (!response.ok) return null;
        return (await response.json()) as T;
    } catch (error) {
        if (signal?.aborted) throw error;
        return null;
    }
};

export const fetchLyricSources = (lookup: LyricsLookup, all: boolean, signal?: AbortSignal) =>
    request<WireLyrics>(lookup, all ? { all: '1' } : {}, signal);

export const fetchLyricsLrc = (lookup: LyricsLookup, signal?: AbortSignal) =>
    request<WireLrc>(lookup, { format: 'lrc' }, signal);
