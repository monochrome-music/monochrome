import type { Album, Track } from '../../types';
import { rememberAlbum, rememberTrack } from '../entities';
import { normalizeAlbum, normalizeTrack } from '../normalize';
import type { RawRelease, RawTrack } from '../raw';
import { dzList, settledPool, uniqueBy, type DzAlbum, type DzArtist, type DzTrack } from './deezer';
import { matchDzAlbum, matchDzTrack } from './match';

const DEFAULT_EXPLORE_WORKER = 'https://cache12345.opsectron3000.workers.dev';
const EXPLORE_WORKER_KEY = 'explore-worker-url';
const FRESH_WINDOW_MS = 120 * 24 * 60 * 60 * 1000;
const MIN_WORKER_ITEMS = 12;

export interface Genre {
    id: number;
    name: string;
}

export interface ExploreResults {
    newAlbums: Album[];
    albums: Album[];
    tracks: Track[];
}

const exploreBase = (): string => {
    const base =
        localStorage.getItem(EXPLORE_WORKER_KEY) ||
        String(import.meta.env.VITE_EXPLORE_WORKER ?? '') ||
        DEFAULT_EXPLORE_WORKER;
    return base.replace(/\/+$/, '');
};

export const getGenres = async (): Promise<Genre[]> =>
    (await dzList<Genre>('/genre')).filter((g) => g.id !== 0).map((g) => ({ id: g.id, name: g.name }));

const exploreFromWorker = async (genreId: number): Promise<ExploreResults | null> => {
    try {
        const response = await fetch(`${exploreBase()}/explore?genre=${genreId}`);
        if (!response.ok) return null;
        const data = (await response.json()) as {
            tracks?: RawTrack[];
            newAlbums?: RawRelease[];
            albums?: RawRelease[];
        };
        const tracks = (data.tracks ?? []).map(normalizeTrack);
        const newAlbums = (data.newAlbums ?? []).map(normalizeAlbum);
        const albums = (data.albums ?? []).map(normalizeAlbum);
        if (tracks.length + newAlbums.length + albums.length < MIN_WORKER_ITEMS) return null;
        tracks.forEach(rememberTrack);
        [...newAlbums, ...albums].forEach(rememberAlbum);
        return { newAlbums, albums, tracks };
    } catch {
        return null;
    }
};

const matchTracks = async (tracks: DzTrack[], limit: number) =>
    uniqueBy(await settledPool(tracks, 8, matchDzTrack), (t) => t.id, limit);

const matchAlbums = async (albums: DzAlbum[], limit: number) =>
    uniqueBy(
        await settledPool(albums, 8, (a) => (a.artist?.name ? matchDzAlbum(a, a.artist.name) : Promise.resolve(null))),
        (a) => a.id,
        limit
    );

const byReleaseDesc = (x: DzAlbum, y: DzAlbum) => Date.parse(y.release_date ?? '') - Date.parse(x.release_date ?? '');

const exploreLocal = async (genreId: number): Promise<ExploreResults> => {
    const [releases, selection, chartAlbums, chartTracks] = await Promise.all([
        dzList<DzAlbum>(`/editorial/${genreId}/releases?limit=30`),
        dzList<DzAlbum>(`/editorial/${genreId}/selection`),
        dzList<DzAlbum>(`/chart/${genreId}/albums?limit=40`),
        dzList<DzTrack>(`/chart/${genreId}/tracks?limit=40`),
    ]);
    const artists = new Map<number, DzArtist>();
    for (const item of [...chartTracks, ...chartAlbums]) {
        if (item.artist?.id && !artists.has(item.artist.id)) artists.set(item.artist.id, item.artist);
    }
    const cutoff = Date.now() - FRESH_WINDOW_MS;
    const latest = await settledPool([...artists.values()].slice(0, 30), 6, async (artist): Promise<DzAlbum | null> => {
        const list = await dzList<DzAlbum>(`/artist/${artist.id}/albums?limit=25`);
        const recent = list
            .filter((x) => x.record_type !== 'single' && Date.parse(x.release_date ?? '') >= cutoff)
            .sort(byReleaseDesc)[0];
        return recent ? { ...recent, artist } : null;
    });
    const fresh = [...releases, ...latest.filter((a): a is DzAlbum => a !== null).sort(byReleaseDesc), ...selection];
    const [newAlbums, albums, tracks] = await Promise.all([
        matchAlbums(fresh, 24),
        matchAlbums(chartAlbums, 24),
        matchTracks(chartTracks, 30),
    ]);
    return { newAlbums, albums, tracks };
};

export const explore = async (genreId = 0): Promise<ExploreResults> =>
    (await exploreFromWorker(genreId)) ?? exploreLocal(genreId);
