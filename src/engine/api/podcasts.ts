import type { Episode, Page, Podcast, Track } from '../types';
import { LruCache } from './cache';
import { getJson, type RequestOptions } from './http';

const BASE_URL = 'https://api.podcastindex.org/api/1.0';
const API_KEY = 'YU5HMSDYBQQVYDF6QN4P';
const API_SECRET = '8hCvpjSL7T$S7^5ftnf5MhqQwYUYVjM^fmUL3Ld$';
const CACHE_TTL_MS = 5 * 60 * 1000;
const EPISODE_PAGE_SIZE = 50;

interface RawPodcast {
    id: number;
    podcastGuid?: string;
    title?: string;
    author?: string;
    ownerName?: string;
    description?: string;
    image?: string;
    artwork?: string;
    link?: string;
    url?: string;
    language?: string;
    categories?: Record<string, string> | null;
    explicit?: boolean;
    episodeCount?: number;
    newestItemPubdate?: number;
    newestItemPublishTime?: number;
}

interface RawEpisode {
    id: number;
    title?: string;
    description?: string;
    link?: string;
    guid?: string;
    datePublished?: number;
    enclosureUrl?: string;
    enclosureType?: string;
    enclosureLength?: number;
    duration?: number;
    explicit?: number | boolean;
    episode?: number | null;
    episodeType?: string;
    season?: number | null;
    image?: string;
    feedImage?: string;
    feedId?: number;
    feedTitle?: string;
}

interface RawResponse {
    status?: string | boolean;
    count?: number;
    feeds?: RawPodcast[];
    feed?: RawPodcast;
    items?: RawEpisode[];
}

const cache = new LruCache<string, { at: number; data: RawResponse }>(100);

const sha1Hex = async (text: string): Promise<string> => {
    const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
};

const request = async (
    path: string,
    params: Record<string, string | number | boolean | undefined>,
    { signal }: RequestOptions
): Promise<RawResponse | null> => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== false) query.set(key, value === true ? '' : String(value));
    }
    const url = `${BASE_URL}${path}?${query}`;
    const hit = cache.get(url);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data;
    const date = String(Math.floor(Date.now() / 1000));
    const data = await getJson<RawResponse>(url, {
        signal,
        headers: {
            'User-Agent': 'MonochromeMusic/1.0',
            'X-Auth-Key': API_KEY,
            'X-Auth-Date': date,
            Authorization: await sha1Hex(API_KEY + API_SECRET + date),
        },
    });
    if (String(data.status) !== 'true') return null;
    cache.set(url, { at: Date.now(), data });
    return data;
};

const toPodcast = (raw: RawPodcast): Podcast => ({
    kind: 'podcast',
    id: String(raw.id),
    guid: raw.podcastGuid ?? '',
    title: raw.title || 'Unknown Podcast',
    author: raw.author || raw.ownerName || '',
    description: raw.description ?? '',
    image: raw.image || raw.artwork || null,
    link: raw.link ?? '',
    feedUrl: raw.url ?? '',
    language: raw.language ?? '',
    categories: raw.categories ?? {},
    explicit: !!raw.explicit,
    episodeCount: raw.episodeCount ?? 0,
    newestEpisodeAt: raw.newestItemPubdate || raw.newestItemPublishTime || null,
});

const toEpisode = (raw: RawEpisode): Episode => ({
    kind: 'episode',
    id: String(raw.id),
    title: raw.title || 'Unknown Episode',
    description: raw.description ?? '',
    link: raw.link ?? '',
    guid: raw.guid ?? '',
    publishedAt: raw.datePublished ?? 0,
    audioUrl: raw.enclosureUrl ?? '',
    mimeType: raw.enclosureType ?? '',
    sizeBytes: raw.enclosureLength ?? 0,
    duration: raw.duration ?? 0,
    explicit: !!raw.explicit,
    episode: raw.episode ?? null,
    season: raw.season ?? null,
    episodeType: raw.episodeType || 'full',
    image: raw.image || raw.feedImage || null,
    feedId: String(raw.feedId ?? ''),
    feedTitle: raw.feedTitle ?? '',
    feedImage: raw.feedImage || null,
});

interface PodcastSearchOptions extends RequestOptions {
    max?: number;
    clean?: boolean;
    byTitle?: boolean;
}

export const searchPodcasts = async (
    query: string,
    { max = 20, clean = false, byTitle = false, signal }: PodcastSearchOptions = {}
): Promise<Podcast[]> => {
    if (!query.trim()) return [];
    const path = byTitle ? '/search/bytitle' : '/search/byterm';
    const data = await request(path, { q: query, max, clean, pretty: true }, { signal });
    return (data?.feeds ?? []).map(toPodcast);
};

export const getPodcast = async (feedId: string, options: RequestOptions = {}): Promise<Podcast | null> => {
    const data = await request('/podcasts/byfeedid', { id: feedId }, options);
    return data?.feed ? toPodcast(data.feed) : null;
};

interface EpisodeOptions extends RequestOptions {
    max?: number;
    offset?: number;
}

export const getEpisodes = async (
    feedId: string,
    { max = EPISODE_PAGE_SIZE, offset = 0, signal }: EpisodeOptions = {}
): Promise<Page<Episode>> => {
    const data = await request('/episodes/byfeedid', { id: feedId, max, offset: offset || undefined }, { signal });
    const items = (data?.items ?? []).map(toEpisode);
    return { items, total: data?.count ?? items.length, hasMore: items.length === max };
};

interface TrendingOptions extends RequestOptions {
    max?: number;
    lang?: string;
    category?: string;
    since?: number;
}

export const getTrendingPodcasts = async ({ max = 20, lang, category, since, signal }: TrendingOptions = {}): Promise<
    Podcast[]
> => {
    const data = await request('/podcasts/trending', { max, lang, cat: category, since }, { signal });
    return (data?.feeds ?? []).map(toPodcast);
};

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
