import type { Album, Artist, SearchResults, Track } from '../types';
import { LruCache, RequestDeduper } from './cache';
import { rememberAlbum, rememberArtist, rememberTrack } from './entities';
import { catalogJson, type RequestOptions } from './http';
import { normalizeAlbum, normalizeArtist, normalizeSearch, normalizeTrack } from './normalize';
import type { RawSearch } from './raw';

interface SearchOptions extends RequestOptions {
    hint?: boolean;
    skipCache?: boolean;
}

interface KindSearchOptions extends RequestOptions {
    limit?: number;
    skipCache?: boolean;
}

const EMPTY: SearchResults = { tracks: [], albums: [], artists: [] };

const results = new LruCache<string, SearchResults>(100);
const kindResults = new LruCache<string, Track[] | Album[] | Artist[]>(200);
const deduper = new RequestDeduper();

export const search = async (query: string, options: SearchOptions = {}): Promise<SearchResults> => {
    const q = query.trim();
    if (!q) return EMPTY;
    const cacheKey = `search:${q.toLowerCase()}`;
    const cached = options.skipCache ? undefined : results.get(cacheKey);
    if (cached) return cached;
    const hint = options.hint === true;
    return deduper.run(
        hint ? `${cacheKey}:hint` : cacheKey,
        async (signal) => {
            const params = new URLSearchParams({ q });
            if (hint) params.set('hint', '1');
            const normalized = normalizeSearch(await catalogJson<RawSearch>(`/search?${params}`, { signal }));
            normalized.tracks.forEach(rememberTrack);
            normalized.albums.forEach(rememberAlbum);
            normalized.artists.forEach(rememberArtist);
            if (!hint || normalized.tracks.length) results.set(cacheKey, normalized);
            return normalized;
        },
        options.signal
    );
};

const searchKind = async <K extends 'tracks' | 'releases' | 'artists', R, T extends Track | Album | Artist>(
    kind: K,
    query: string,
    options: KindSearchOptions,
    normalize: (raw: R) => T,
    remember: (item: T) => void
): Promise<T[]> => {
    const q = query.trim();
    if (!q) return [];
    const limit = options.limit ?? 20;
    const cacheKey = `${kind}:${q.toLowerCase()}:${limit}`;
    const cached = options.skipCache ? undefined : kindResults.get(cacheKey);
    if (cached) return cached as T[];
    return deduper.run(
        cacheKey,
        async (signal) => {
            const params = new URLSearchParams({ q, limit: String(limit) });
            const raw = await catalogJson<Partial<Record<K, R[]>>>(`/search/${kind}?${params}`, { signal });
            const items = (raw[kind] ?? []).map(normalize);
            items.forEach(remember);
            kindResults.set(cacheKey, items as Track[] | Album[] | Artist[]);
            return items;
        },
        options.signal
    );
};

export const searchTracks = (query: string, options: KindSearchOptions = {}): Promise<Track[]> =>
    searchKind('tracks', query, options, normalizeTrack, rememberTrack);

export const searchAlbums = (query: string, options: KindSearchOptions = {}): Promise<Album[]> =>
    searchKind('releases', query, options, normalizeAlbum, rememberAlbum);

export const searchArtists = (query: string, options: KindSearchOptions = {}): Promise<Artist[]> =>
    searchKind('artists', query, options, normalizeArtist, rememberArtist);

export const clearSearchCache = (): void => {
    results.clear();
    kindResults.clear();
};
