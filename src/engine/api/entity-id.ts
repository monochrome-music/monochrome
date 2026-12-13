import type { Id, Track } from '../types';
import { matchCatalogTrack } from './catalog';
import { searchAlbums } from './search';

export type EntityKind = 'album' | 'artist';

const LEGACY_ID = /^\d{1,12}$/;

const norm = (value: string | null | undefined): string => (value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

export const isLegacyEntityId = (id: Id): boolean => LEGACY_ID.test(id);

const findAlbumByTitle = async (track: Track): Promise<Id | null> => {
    const title = norm(track.album?.title);
    if (!title) return null;
    const artist = norm(track.artist.name);
    const albums = await searchAlbums(`${artist} ${title}`.trim()).catch(() => []);
    const hit = albums.find((album) => norm(album.title) === title && (!artist || norm(album.artist.name) === artist));
    return hit?.id ?? null;
};

export const catalogEntityId = async (track: Track, kind: EntityKind, id: Id): Promise<Id> => {
    if (!isLegacyEntityId(id) || !track.title) return id;
    const match = await matchCatalogTrack({
        title: track.title,
        artist: track.artist.name,
        isrc: track.isrc,
        duration: track.duration,
    }).catch(() => null);
    if (!match) return kind === 'album' ? ((await findAlbumByTitle(track)) ?? id) : id;
    if (kind === 'album') return match.album?.id || id;
    const wanted = norm([track.artist, ...track.artists].find((artist) => artist.id === id)?.name);
    const candidates = [match.artist, ...match.artists].filter((artist) => artist.id);
    const hit = wanted ? candidates.find((artist) => norm(artist.name) === wanted) : undefined;
    return (hit ?? candidates[0])?.id || id;
};
