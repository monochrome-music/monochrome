import { useSyncExternalStore } from 'react';
import {
    blockAlbum,
    blockArtist,
    blockTrack,
    isAlbumBlocked,
    isArtistBlocked,
    isTrackBlocked,
    subscribeBlocklist,
    unblockAlbum,
    unblockArtist,
    unblockTrack,
} from '@/engine/storage/content-blocking';
import type { Album, ArtistRef, Track } from '@/engine/types';
import { toast } from '@/ui';

let version = 0;
const subscribe = (listener: () => void) =>
    subscribeBlocklist(() => {
        version++;
        listener();
    });

export const useBlocklistVersion = (): number => useSyncExternalStore(subscribe, () => version);

export type AlbumLike = Pick<Album, 'id' | 'title' | 'artist'>;

export const toggleTrackBlock = (track: Track): void => {
    const blocked = isTrackBlocked(track.id);
    if (blocked) unblockTrack(track.id);
    else blockTrack(track);
    toast(blocked ? `Unblocked "${track.title}"` : `Blocked "${track.title}"`);
};

export const toggleAlbumBlock = (album: AlbumLike): void => {
    const blocked = isAlbumBlocked(album.id);
    if (blocked) unblockAlbum(album.id);
    else blockAlbum(album);
    toast(blocked ? `Unblocked "${album.title}"` : `Blocked "${album.title}"`);
};

export const toggleArtistBlock = (artist: Pick<ArtistRef, 'id' | 'name'>): void => {
    const blocked = isArtistBlocked(artist.id);
    if (blocked) unblockArtist(artist.id);
    else blockArtist(artist);
    toast(blocked ? `Unblocked ${artist.name}` : `Blocked ${artist.name}`);
};

export const blockReason = (track: Track): string =>
    isTrackBlocked(track.id) ? 'Track blocked' : isArtistBlocked(track.artist.id) ? 'Artist blocked' : 'Album blocked';
