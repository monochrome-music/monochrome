import type { Album, Track } from '../../types';
import { cleanString } from '@/lib/text';
import { PersistentCache } from '../cache';
import {
    dz,
    dzList,
    forgetDz,
    interleave,
    settledPool,
    uniqueBy,
    type DzAlbum,
    type DzArtist,
    type DzTrack,
} from './deezer';
import { matchDzAlbum, matchDzTrack } from './match';

const RECS_TTL_MS = 6 * 60 * 60 * 1000;
const RECS_MAX = 20;
const COMPILATION_RE = /\b(best of|greatest hits|gold|essential|collection|anthology|hits|live|unplugged|b-sides)\b/i;

const trackRecs = new PersistentCache<Track[]>('dz-recs-cache-v2', RECS_TTL_MS, RECS_MAX);
const albumRecs = new PersistentCache<Album[]>('dz-album-recs-cache-v2', RECS_TTL_MS, RECS_MAX);

type Seed = Pick<Track, 'title' | 'isrc' | 'artist' | 'artists'>;

const seedArtistName = (seed: Seed) => seed.artist.name || seed.artists[0]?.name || '';

const shuffled = <T>(items: T[]): T[] =>
    items
        .map((item) => ({ item, key: Math.random() }))
        .sort((a, b) => a.key - b.key)
        .map(({ item }) => item);

export const deezerArtistId = async (name: string): Promise<number | null> => {
    if (!name) return null;
    const items = await dzList<DzArtist>(`/search/artist?q=${encodeURIComponent(name)}&limit=5`);
    const want = cleanString(name);
    return (items.find((a) => cleanString(a.name) === want) ?? items[0])?.id ?? null;
};

const artistIdForSeed = async (seed: Seed): Promise<number | null> => {
    const isrc = (seed.isrc || '').trim();
    if (isrc) {
        const track = await dz<DzTrack>(`/track/isrc:${encodeURIComponent(isrc)}`).catch(() => null);
        if (track?.artist?.id) return track.artist.id;
    }
    return deezerArtistId(seedArtistName(seed));
};

const seedArtistIds = async (seeds: Seed[], max: number): Promise<number[]> => {
    const byName = new Map<string, Seed>();
    for (const seed of seeds) {
        const name = cleanString(seedArtistName(seed));
        if (name && !byName.has(name)) byName.set(name, seed);
        if (byName.size >= max) break;
    }
    const ids = await settledPool([...byName.values()], 4, artistIdForSeed);
    return [...new Set(ids.filter((id): id is number => id !== null))];
};

const seedKey = (kind: string, seeds: Seed[], limit: number): string | null => {
    const names = [...new Set(seeds.map((s) => cleanString(seedArtistName(s))).filter(Boolean))].sort();
    return names.length ? `${kind}:${limit}:${names.join(',')}` : null;
};

const pairKey = (artist: string | undefined, title: string | undefined) =>
    `${cleanString(artist)}|${cleanString(title)}`;

const buildRecommendedTracks = async (seeds: Seed[], limit: number, fresh: boolean): Promise<Track[]> => {
    const artistIds = await seedArtistIds(seeds, 6);
    if (!artistIds.length) return [];
    const radioPath = (id: number) => `/artist/${id}/radio?limit=40`;
    if (fresh) artistIds.forEach((id) => forgetDz(radioPath(id)));
    const radios = await Promise.all(artistIds.map((id) => dzList<DzTrack>(radioPath(id))));
    const exclude = new Set(seeds.map((s) => pairKey(seedArtistName(s), s.title)));
    const candidates = interleave(radios.map(shuffled)).filter((t) => {
        const key = pairKey(t.artist?.name, t.title_short || t.title);
        if (exclude.has(key)) return false;
        exclude.add(key);
        return true;
    });
    const matched = await settledPool(candidates.slice(0, Math.ceil(limit * 1.3)), 4, matchDzTrack);
    return matched.filter((t): t is Track => t !== null);
};

interface RecommendationOptions {
    limit?: number;
    skipCache?: boolean;
}

export const recommendedTracks = async (
    seeds: Seed[],
    { limit = 20, skipCache = false }: RecommendationOptions = {}
): Promise<Track[]> => {
    const key = seedKey('t', seeds, limit);
    if (!key) return [];
    if (skipCache) trackRecs.delete(key);
    return trackRecs.wrap(key, () => buildRecommendedTracks(seeds, limit, skipCache));
};

const pickAlbum = async (artist: DzArtist): Promise<Album | null> => {
    const albums = await dzList<DzAlbum>(`/artist/${artist.id}/albums?limit=25`);
    const full = albums.filter((x) => x.record_type === 'album' && !COMPILATION_RE.test(x.title || ''));
    const pool = (full.length ? full : albums).sort((x, y) => (y.fans || 0) - (x.fans || 0)).slice(0, 3);
    const [top] = pool;
    if (!top) return null;
    const choice = pool[Math.floor(Math.random() * pool.length)] ?? top;
    return (await matchDzAlbum(choice, artist.name)) ?? (choice !== top ? matchDzAlbum(top, artist.name) : null);
};

const albumsFromRelated = async (artistIds: number[], limit: number): Promise<Album[]> => {
    const related = await Promise.all(artistIds.map((id) => dzList<DzArtist>(`/artist/${id}/related?limit=12`)));
    const seen = new Set(artistIds);
    const artists = interleave(related).filter((a) => !seen.has(a.id) && !!seen.add(a.id));
    const picks = await settledPool(artists.slice(0, Math.ceil(limit * 1.6)), 4, pickAlbum);
    return uniqueBy(picks, (a) => a.id, limit);
};

export const recommendedAlbums = async (
    seeds: Seed[],
    { limit = 12 }: RecommendationOptions = {}
): Promise<Album[]> => {
    const key = seedKey('a', seeds, limit);
    if (!key) return [];
    return albumRecs.wrap(key, async () => {
        const artistIds = await seedArtistIds(seeds, 5);
        return artistIds.length ? albumsFromRelated(artistIds, limit) : [];
    });
};

export const similarAlbumsForArtist = async (artistName: string, limit = 12): Promise<Album[]> => {
    const id = await deezerArtistId(artistName);
    return id ? albumsFromRelated([id], limit) : [];
};
