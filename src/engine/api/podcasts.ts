import type { Episode, Page, Podcast, Track } from '../types';
import { LruCache } from './cache';
import { API_ROOT, getJson, type RequestOptions } from './http';

const BASE_URL = `${API_ROOT}/podcasts`;
const CACHE_TTL_MS = 5 * 60 * 1000;
const EPISODE_PAGE_SIZE = 50;

interface RawShow {
    id: string;
    title?: string;
    author?: string | null;
    description?: string | null;
    image?: string | null;
    link?: string | null;
    language?: string | null;
    explicit?: boolean;
    genres?: string[];
    categories?: string[];
    episodeCount?: number | null;
    latest?: string | null;
    podcastGuid?: string | null;
}

interface RawEpisode {
    id: string;
    guid?: string | null;
    title?: string;
    description?: string | null;
    published?: string | null;
    duration?: number | null;
    image?: string | null;
    season?: number | null;
    episode?: number | null;
    type?: string | null;
    explicit?: boolean;
    mime?: string | null;
    size?: number | null;
    link?: string | null;
    stream?: string | null;
    show?: { id: string; title?: string } | null;
}

interface RawShowPage {
    show: RawShow;
    episodes: RawEpisode[];
    total: number;
    offset: number;
    limit: number;
}

export interface PodcastGenre {
    id: number;
    name: string;
}

const cache = new LruCache<string, { at: number; data: unknown }>(100);

const request = async <T>(
    path: string,
    params: Record<string, string | number | undefined>,
    { signal }: RequestOptions
): Promise<T> => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') query.set(key, String(value));
    }
    const qs = query.toString();
    const url = `${BASE_URL}${path}${qs ? `?${qs}` : ''}`;
    const hit = cache.get(url);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data as T;
    const data = await getJson<T>(url, { signal });
    cache.set(url, { at: Date.now(), data });
    return data;
};

const seconds = (iso: string | null | undefined): number => {
    const ms = iso ? Date.parse(iso) : NaN;
    return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0;
};

const absolute = (path: string | null | undefined): string =>
    !path ? '' : /^https?:/.test(path) ? path : `${API_ROOT}${path}`;

const toPodcast = (raw: RawShow): Podcast => {
    const categories = raw.categories ?? raw.genres ?? [];
    return {
        kind: 'podcast',
        id: raw.id,
        guid: raw.podcastGuid ?? '',
        title: raw.title || 'Unknown Podcast',
        author: raw.author ?? '',
        description: raw.description ?? '',
        image: raw.image || null,
        link: raw.link ?? '',
        feedUrl: '',
        language: raw.language ?? '',
        categories: Object.fromEntries(categories.map((name, index) => [String(index), name])),
        explicit: !!raw.explicit,
        episodeCount: raw.episodeCount ?? 0,
        newestEpisodeAt: seconds(raw.latest) || null,
    };
};

const toEpisode = (raw: RawEpisode, show?: Pick<RawShow, 'id' | 'title' | 'image'>): Episode => ({
    kind: 'episode',
    id: raw.id,
    title: raw.title || 'Unknown Episode',
    description: raw.description ?? '',
    link: raw.link ?? '',
    guid: raw.guid ?? '',
    publishedAt: seconds(raw.published),
    audioUrl: absolute(raw.stream),
    mimeType: raw.mime ?? '',
    sizeBytes: raw.size ?? 0,
    duration: raw.duration ?? 0,
    explicit: !!raw.explicit,
    episode: raw.episode ?? null,
    season: raw.season ?? null,
    episodeType: raw.type || 'full',
    image: raw.image || show?.image || null,
    feedId: show?.id ?? raw.show?.id ?? '',
    feedTitle: show?.title ?? raw.show?.title ?? '',
    feedImage: show?.image || null,
});

interface PodcastSearchOptions extends RequestOptions {
    max?: number;
    country?: string;
}

export const searchPodcasts = async (
    query: string,
    { max = 40, country, signal }: PodcastSearchOptions = {}
): Promise<Podcast[]> => {
    if (!query.trim()) return [];
    const data = await request<{ shows?: RawShow[] }>('/search', { q: query, limit: max, country }, { signal });
    return (data.shows ?? []).map(toPodcast);
};

export const searchEpisodes = async (
    query: string,
    { max = 50, country, signal }: PodcastSearchOptions = {}
): Promise<Episode[]> => {
    if (!query.trim()) return [];
    const data = await request<{ episodes?: RawEpisode[] }>(
        '/search/episodes',
        { q: query, limit: max, country },
        { signal }
    );
    return (data.episodes ?? []).map((raw) => toEpisode(raw));
};

const showPage = (feedId: string, max: number, offset: number, signal?: AbortSignal) =>
    request<RawShowPage>(
        `/shows/${encodeURIComponent(feedId)}`,
        { limit: max, offset: offset || undefined },
        { signal }
    );

export const getPodcast = async (feedId: string, { signal }: RequestOptions = {}): Promise<Podcast | null> => {
    const data = await showPage(feedId, 1, 0, signal);
    return data?.show ? toPodcast(data.show) : null;
};

interface EpisodeOptions extends RequestOptions {
    max?: number;
    offset?: number;
}

export const getEpisodes = async (
    feedId: string,
    { max = EPISODE_PAGE_SIZE, offset = 0, signal }: EpisodeOptions = {}
): Promise<Page<Episode>> => {
    const data = await showPage(feedId, max, offset, signal);
    const items = (data?.episodes ?? []).map((raw) => toEpisode(raw, data.show));
    const total = data?.total ?? items.length;
    return { items, total, hasMore: offset + items.length < total };
};

interface ChartOptions extends RequestOptions {
    max?: number;
    country?: string;
    genre?: number | null;
}

export const getTopPodcasts = async ({ max = 50, country, genre, signal }: ChartOptions = {}): Promise<Podcast[]> => {
    const data = await request<{ shows?: RawShow[] }>(
        '/top',
        { limit: max, country, genre: genre ?? undefined },
        { signal }
    );
    return (data.shows ?? []).map(toPodcast);
};

export const getTrendingPodcasts = getTopPodcasts;

export const getPodcastGenres = async ({ signal }: RequestOptions = {}): Promise<PodcastGenre[]> => {
    const data = await request<{ genres?: PodcastGenre[] }>('/genres', {}, { signal });
    return data.genres ?? [];
};

export const isPodcastStream = (url: string): boolean => url.startsWith(`${BASE_URL}/listen/`);

export const episodeToTrack = (episode: Episode, podcast?: Pick<Podcast, 'title' | 'image'> | null): Track => {
    const author = { id: episode.feedId, name: podcast?.title || episode.feedTitle || 'Podcast' };
    return {
        kind: 'track',
        id: `podcast-${episode.id}`,
        title: episode.title,
        version: null,
        duration: episode.duration,
        explicit: episode.explicit,
        isrc: null,
        artist: author,
        artists: [author],
        album: {
            id: episode.feedId,
            title: author.name,
            cover: episode.image || podcast?.image || episode.feedImage,
            releaseDate: episode.publishedAt ? new Date(episode.publishedAt * 1000).toISOString().slice(0, 10) : null,
            label: null,
            copyright: null,
        },
        trackNumber: episode.episode ?? 0,
        discNumber: 1,
        unavailable: !episode.audioUrl,
        audioQuality: 'HIGH',
        recordingId: null,
        copyrights: [],
        source: {
            type: 'podcast',
            audioUrl: episode.audioUrl,
            mimeType: episode.mimeType,
            feedId: episode.feedId,
            publishedAt: episode.publishedAt,
        },
    };
};
