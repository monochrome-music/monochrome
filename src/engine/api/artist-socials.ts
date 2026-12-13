import { PersistentCache } from './cache';
import { getJson, type RequestOptions } from './http';

const MB_ROOT = 'https://musicbrainz.org/ws/2/artist';
const MB_HEADERS = { 'User-Agent': 'Monochrome/2.0.0 ( https://github.com/monochrome-music/monochrome )' };
const SOCIAL_TYPES = new Set([
    'social network',
    'streaming',
    'official homepage',
    'youtube',
    'video channel',
    'free streaming',
    'soundcloud',
    'bandcamp',
    'patronage',
    'last.fm',
    'discogs',
    'songkick',
    'bandsintown',
]);

interface MbSearch {
    artists?: { id: string }[];
}

interface MbArtist {
    relations?: { type: string; url: { resource: string } }[];
}

const cache = new PersistentCache<string[]>('artist-socials-cache', 24 * 60 * 60 * 1000, 100);

const fetchSocials = async (name: string, signal?: AbortSignal): Promise<string[]> => {
    const search = await getJson<MbSearch>(`${MB_ROOT}/?query=artist:${encodeURIComponent(name)}&fmt=json`, {
        headers: MB_HEADERS,
        signal,
    });
    const id = search.artists?.[0]?.id;
    if (!id) return [];
    const artist = await getJson<MbArtist>(`${MB_ROOT}/${id}?inc=url-rels&fmt=json`, { headers: MB_HEADERS, signal });
    return (artist.relations ?? [])
        .filter((relation) => SOCIAL_TYPES.has(relation.type))
        .map((relation) => relation.url.resource);
};

export const getArtistSocials = (name: string, { signal }: RequestOptions = {}): Promise<string[]> =>
    cache.wrap(name, () => fetchSocials(name, signal));
