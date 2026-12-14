import type { Id, Track } from '../types';
import { getFavorite } from '../storage/favorites';
import { matchCatalogTrack } from './catalog';
import { searchAlbums } from './search';

export type EntityKind = 'album' | 'artist';

const LEGACY_ID = /^\d{1,12}$/;

const norm = (value: string | null | undefined): string => (value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

export const isLegacyEntityId = (id: Id): boolean => LEGACY_ID.test(id);

const loose = (value: string | null | undefined): string =>
    (value ?? '')
        .replace(/[º°ª]/g, '')
        .normalize('NFKD')
        .toLowerCase()
        .replace(/\s*[([].*?[)\]]/g, '')
        .replace(/\p{M}|[^\p{L}\p{N}]+/gu, '');

const findAlbum = async (rawTitle: string | null | undefined, rawArtist: string | null | undefined): Promise<Id | null> => {
    const title = norm(rawTitle);
    if (!title) return null;
    const artist = norm(rawArtist);
    const albums = await searchAlbums(`${artist} ${title}`.trim()).catch(() => []);
    const hit =
        albums.find((album) => norm(album.title) === title && (!artist || norm(album.artist.name) === artist)) ??
        albums.find(
            (album) => loose(album.title) === loose(title) && (!artist || loose(album.artist.name) === loose(artist))
        );
    return hit?.id ?? null;
};

const findAlbumByTitle = (track: Track): Promise<Id | null> => findAlbum(track.album?.title, track.artist.name);

export const resolveLegacyAlbum = async (id: Id): Promise<Id | null> => {
    if (!isLegacyEntityId(id)) return null;
    const saved = await getFavorite('album', id).catch(() => null);
    return saved ? findAlbum(saved.title, saved.artist.name) : null;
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
