import { isBlockedMetadata } from '../api/content-filter';
import type { Album, Artist, Id, Track } from '../types';
import { readJson, writeJson } from './local';

interface BlockedArtist {
    id: Id;
    name: string | null;
    blockedAt: number;
    hardcoded?: boolean;
}

interface BlockedItem {
    id: Id;
    title: string;
    artist: string;
    blockedAt: number;
}

const KEYS = { artists: 'blocked-artists', tracks: 'blocked-tracks', albums: 'blocked-albums' } as const;

const HARDCODED_BLOCKED_ARTIST_IDS: readonly string[] = ['3995478'];

const listeners = new Set<() => void>();

const changed = () => {
    for (const listener of listeners) listener();
};

export const subscribeBlocklist = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

const sameId = (a: unknown, b: unknown) => String(a) === String(b);

const userBlockedArtists = (): BlockedArtist[] => readJson<BlockedArtist[]>(KEYS.artists, []);

export const getBlockedArtists = (): BlockedArtist[] => [
    ...HARDCODED_BLOCKED_ARTIST_IDS.map((id) => ({ id, name: null, blockedAt: 0, hardcoded: true })),
    ...userBlockedArtists(),
];

export const getBlockedTracks = (): BlockedItem[] => readJson<BlockedItem[]>(KEYS.tracks, []);

export const getBlockedAlbums = (): BlockedItem[] => readJson<BlockedItem[]>(KEYS.albums, []);

const containsId = (items: readonly { id: Id }[], id: Id | null | undefined): boolean =>
    !!id && items.some((item) => sameId(item.id, id));

export const isArtistBlocked = (id: Id | null | undefined): boolean => containsId(getBlockedArtists(), id);

export const isTrackBlocked = (id: Id | null | undefined): boolean => containsId(getBlockedTracks(), id);

export const isAlbumBlocked = (id: Id | null | undefined): boolean => containsId(getBlockedAlbums(), id);

const isHardcodedBlockedArtist = (id: Id | null | undefined): boolean =>
    !!id && HARDCODED_BLOCKED_ARTIST_IDS.includes(id);

const removeBlocked = (key: string, items: readonly { id: Id }[], id: Id): void => {
    writeJson(
        key,
        items.filter((item) => !sameId(item.id, id))
    );
    changed();
};

export const blockArtist = (artist: Pick<Artist, 'id' | 'name'>): void => {
    if (isArtistBlocked(artist.id)) return;
    writeJson(KEYS.artists, [
        ...userBlockedArtists(),
        { id: artist.id, name: artist.name || 'Unknown Artist', blockedAt: Date.now() },
    ]);
    changed();
};

export const unblockArtist = (id: Id): void => removeBlocked(KEYS.artists, userBlockedArtists(), id);

const blockItem = (key: string, items: BlockedItem[], id: Id, title: string, artist: string) => {
    if (containsId(items, id)) return;
    writeJson(key, [...items, { id, title, artist, blockedAt: Date.now() }]);
    changed();
};

export const blockTrack = (track: Pick<Track, 'id' | 'title' | 'artist'>): void =>
    blockItem(
        KEYS.tracks,
        getBlockedTracks(),
        track.id,
        track.title || 'Unknown Track',
        track.artist.name || 'Unknown Artist'
    );

export const blockAlbum = (album: Pick<Album, 'id' | 'title' | 'artist'>): void =>
    blockItem(
        KEYS.albums,
        getBlockedAlbums(),
        album.id,
        album.title || 'Unknown Album',
        album.artist.name || 'Unknown Artist'
    );

export const unblockTrack = (id: Id): void => removeBlocked(KEYS.tracks, getBlockedTracks(), id);

export const unblockAlbum = (id: Id): void => removeBlocked(KEYS.albums, getBlockedAlbums(), id);

export const clearAllBlocked = (): void => {
    for (const key of Object.values(KEYS)) localStorage.removeItem(key);
    changed();
};

export const totalBlockedCount = (): number =>
    getBlockedArtists().length + getBlockedTracks().length + getBlockedAlbums().length;

type TrackLike = Pick<Track, 'id' | 'artist' | 'artists' | 'copyrights'> & {
    album: Pick<NonNullable<Track['album']>, 'id' | 'label' | 'copyright'> | null;
};

type AlbumLike = Pick<Album, 'id' | 'artist' | 'artists' | 'label' | 'copyright' | 'copyrights'>;

const blockedArtistIn = (item: { artist: { id: Id } | null; artists: { id: Id }[] }, test: (id: Id) => boolean) =>
    (!!item.artist?.id && test(item.artist.id)) || item.artists.some((a) => test(a.id));

export const shouldHideTrack = (track: TrackLike | null | undefined): boolean => {
    if (!track) return true;
    return (
        isBlockedMetadata(track) ||
        isBlockedMetadata(track.album) ||
        isTrackBlocked(track.id) ||
        blockedArtistIn(track, isArtistBlocked) ||
        isAlbumBlocked(track.album?.id)
    );
};

const shouldHideAlbum = (album: AlbumLike | null | undefined): boolean => {
    if (!album) return true;
    return isBlockedMetadata(album) || isAlbumBlocked(album.id) || blockedArtistIn(album, isArtistBlocked);
};

const shouldHideArtist = (artist: Pick<Artist, 'id'> | null | undefined): boolean =>
    !artist || isArtistBlocked(artist.id);

export const isHardcodedBlockedTrack = (track: TrackLike | null | undefined): boolean =>
    !!track &&
    (isBlockedMetadata(track) || isBlockedMetadata(track.album) || blockedArtistIn(track, isHardcodedBlockedArtist));

export const isHardcodedBlockedAlbum = (album: AlbumLike | null | undefined): boolean =>
    !!album && (isBlockedMetadata(album) || blockedArtistIn(album, isHardcodedBlockedArtist));

export const filterTracks = <T extends TrackLike>(tracks: T[]): T[] => tracks.filter((t) => !shouldHideTrack(t));

export const filterAlbums = <T extends AlbumLike>(albums: T[]): T[] => albums.filter((a) => !shouldHideAlbum(a));

export const filterArtists = <T extends Pick<Artist, 'id'>>(artists: T[]): T[] =>
    artists.filter((a) => !shouldHideArtist(a));
