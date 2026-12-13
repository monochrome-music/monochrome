import { getAlbum } from '@/engine/api/catalog';
import type { ArtistPage, Track } from '@/engine/types';
import { runPool } from '@/lib/async';

const CONCURRENCY = 4;

export const loadDiscographyTracks = async ({ albums, eps }: ArtistPage): Promise<Track[]> => {
    const pages = await runPool([...albums, ...eps], CONCURRENCY, (album) => getAlbum(album.id).catch(() => null));
    const seen = new Set<string>();
    return pages.flatMap((page) => page?.tracks ?? []).filter((track) => !seen.has(track.id) && !!seen.add(track.id));
};
