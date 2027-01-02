import { cleanString } from '@/lib/text';
import type { Album, Artist, Track } from '../types';
import { rememberAlbum, rememberArtist, rememberTrack } from './entities';
import { MUSIC_ROOT, getJson, withMetadataSource } from './http';
import { normalizeAlbum, normalizeArtist, normalizeTrack } from './normalize';
import type { RawArtist, RawRelease, RawTrack } from './raw';

const TIMEOUT_MS = 20_000;
const DISCOVER_URL = `${MUSIC_ROOT}/v2/discover`;

export interface Genre {
    id: number;
    name: string;
}

export interface ExploreResults {
    newAlbums: Album[];
    albums: Album[];
    tracks: Track[];
}

type Seed = Pick<Track, 'id' | 'artist' | 'artists'>;

interface Options {
    limit?: number;
    skipCache?: boolean;
}

const discover = <T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params))
        if (value !== undefined && value !== '') query.set(key, String(value));
    const qs = query.toString();
    return getJson<T>(withMetadataSource(`${DISCOVER_URL}${path}${qs ? `?${qs}` : ''}`), {
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
};

const tracksOf = (raw: RawTrack[] = []): Track[] => {
    const tracks = raw.map(normalizeTrack);
    tracks.forEach(rememberTrack);
    return tracks;
};

const albumsOf = (raw: RawRelease[] = []): Album[] => {
    const albums = raw.map(normalizeAlbum);
    albums.forEach(rememberAlbum);
    return albums;
};

const artistsOf = (raw: RawArtist[] = []): Artist[] => {
    const artists = raw.map(normalizeArtist);
    artists.forEach(rememberArtist);
    return artists;
};

export const seedIds = (seeds: readonly Seed[], max: number): string => {
    const byArtist = new Map<string, string>();
    const isCurrent = (seed: Seed) => seed.id.startsWith('x:');
    for (const seed of [...seeds.filter(isCurrent), ...seeds.filter((s) => !isCurrent(s))]) {
        const name = cleanString(seed.artist.name || seed.artists[0]?.name || '');
        if (seed.id && name && !byArtist.has(name)) byArtist.set(name, seed.id.replace(/^tracks:track:(?=\d+$)/, ''));
        if (byArtist.size >= max) break;
    }
    return [...byArtist.values()].join(',');
};

export const getGenres = async (): Promise<Genre[]> => (await discover<{ genres?: Genre[] }>('/genres')).genres ?? [];

export const explore = async (genreId = 0): Promise<ExploreResults> => {
    const data = await discover<{ newAlbums?: RawRelease[]; albums?: RawRelease[]; tracks?: RawTrack[] }>('/explore', {
        genre: genreId,
    });
    return { newAlbums: albumsOf(data.newAlbums), albums: albumsOf(data.albums), tracks: tracksOf(data.tracks) };
};

export const recommendedTracks = async (
    seeds: readonly Seed[],
    { limit = 20, skipCache = false }: Options = {}
): Promise<Track[]> => {
    const ids = seedIds(seeds, 6);
    if (!ids) return [];
    const data = await discover<{ tracks?: RawTrack[] }>('/radio', { ids, limit, fresh: skipCache ? 1 : undefined });
    return tracksOf(data.tracks);
};

export const recommendedAlbums = async (
    seeds: readonly Seed[],
    { limit = 12, skipCache = false }: Options = {}
): Promise<Album[]> => {
    const ids = seedIds(seeds, 5);
    if (!ids) return [];
    return albumsOf(
        (await discover<{ albums?: RawRelease[] }>('/albums', { ids, limit, fresh: skipCache ? 1 : undefined })).albums
    );
};

const artistPath = (artist: Pick<Artist, 'id' | 'name'>, kind: string) =>
    `/artist/${encodeURIComponent(artist.id || '_')}/${kind}`;

export const similarArtists = async (artist: Pick<Artist, 'id' | 'name'>, limit = 12): Promise<Artist[]> => {
    if (!artist.id && !artist.name) return [];
    const data = await discover<{ artists?: RawArtist[] }>(artistPath(artist, 'similar'), { name: artist.name, limit });
    return artistsOf(data.artists);
};

export const similarAlbums = async (artist: Pick<Artist, 'id' | 'name'>, limit = 12): Promise<Album[]> => {
    if (!artist.id && !artist.name) return [];
    const data = await discover<{ albums?: RawRelease[] }>(artistPath(artist, 'similar-albums'), {
        name: artist.name,
        limit,
    });
    return albumsOf(data.albums);
};
