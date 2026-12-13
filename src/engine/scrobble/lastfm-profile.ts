import { getJson, type RequestOptions } from '../api/http';
import { lastfm } from './services';

interface RawImage {
    size?: string;
    '#text'?: string;
}

interface RawEntry {
    name?: string;
    artist?: { name?: string; '#text'?: string } | string;
    image?: RawImage[] | RawImage;
    playcount?: string;
    date?: { uts?: string };
    '@attr'?: { nowplaying?: string };
}

export interface LastfmEntry {
    name: string;
    artist: string;
    image: string | null;
    playcount: number;
    nowPlaying: boolean;
    playedAt: number | null;
}

type ListKey = 'recenttracks' | 'topartists' | 'topalbums' | 'toptracks';
type ItemKey = 'track' | 'artist' | 'album';

const SIZES = ['extralarge', 'large', 'medium', 'small'];
const PLACEHOLDERS = ['2a96cbd8b46e442fc41c2b86b821562f', 'c6f59c1e5e7240a4c0d427abd71f3dbb'];

const validImage = (url: string | undefined): url is string =>
    !!url && !PLACEHOLDERS.some((placeholder) => url.includes(placeholder));

export const lastfmImage = (images: RawEntry['image']): string | null => {
    if (!images) return null;
    const list = Array.isArray(images) ? images : [images];
    for (const size of SIZES) {
        const url = list.find((image) => image.size === size)?.['#text'];
        if (validImage(url)) return url;
    }
    return list.map((image) => image['#text']).find(validImage) ?? null;
};

const artistName = (artist: RawEntry['artist']): string =>
    (typeof artist === 'string' ? artist : artist?.name || artist?.['#text']) || 'Unknown Artist';

export const toLastfmEntry = (raw: RawEntry): LastfmEntry => ({
    name: raw.name ?? '',
    artist: artistName(raw.artist),
    image: lastfmImage(raw.image),
    playcount: parseInt(raw.playcount ?? '', 10) || 0,
    nowPlaying: raw['@attr']?.nowplaying === 'true',
    playedAt: raw.date?.uts ? Number(raw.date.uts) * 1000 : null,
});

const fetchList = async (
    method: string,
    listKey: ListKey,
    itemKey: ItemKey,
    user: string,
    limit: number,
    { signal }: RequestOptions
): Promise<LastfmEntry[]> => {
    const params = new URLSearchParams({
        method,
        user,
        api_key: lastfm.config.credentials().apiKey,
        format: 'json',
        limit: String(limit),
    });
    const data = await getJson<Partial<Record<ListKey, Partial<Record<ItemKey, RawEntry[] | RawEntry>>>>>(
        `${lastfm.config.apiUrl}?${params}`,
        { signal }
    );
    const items = data[listKey]?.[itemKey];
    if (!items) return [];
    return (Array.isArray(items) ? items : [items]).map(toLastfmEntry).filter((entry) => entry.name);
};

export const getLastfmRecentTracks = (user: string, options: RequestOptions = {}) =>
    fetchList('user.getrecenttracks', 'recenttracks', 'track', user, 5, options);

export const getLastfmTopArtists = (user: string, options: RequestOptions = {}) =>
    fetchList('user.gettopartists', 'topartists', 'artist', user, 6, options);

export const getLastfmTopAlbums = (user: string, options: RequestOptions = {}) =>
    fetchList('user.gettopalbums', 'topalbums', 'album', user, 6, options);

export const getLastfmTopTracks = (user: string, options: RequestOptions = {}) =>
    fetchList('user.gettoptracks', 'toptracks', 'track', user, 5, options);
