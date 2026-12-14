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
import { i18n } from '@/i18n';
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
    toast(i18n.t(blocked ? 'shared.blocking.unblockedItem' : 'shared.blocking.blockedItem', { title: track.title }));
};

export const toggleAlbumBlock = (album: AlbumLike): void => {
    const blocked = isAlbumBlocked(album.id);
    if (blocked) unblockAlbum(album.id);
    else blockAlbum(album);
    toast(i18n.t(blocked ? 'shared.blocking.unblockedItem' : 'shared.blocking.blockedItem', { title: album.title }));
};

export const toggleArtistBlock = (artist: Pick<ArtistRef, 'id' | 'name'>): void => {
    const blocked = isArtistBlocked(artist.id);
    if (blocked) unblockArtist(artist.id);
    else blockArtist(artist);
    toast(i18n.t(blocked ? 'shared.blocking.unblockedArtist' : 'shared.blocking.blockedArtist', { name: artist.name }));
};

export const blockReason = (track: Track): string =>
    i18n.t(
        isTrackBlocked(track.id)
            ? 'shared.blocking.reasonTrack'
            : isArtistBlocked(track.artist.id)
              ? 'shared.blocking.reasonArtist'
              : 'shared.blocking.reasonAlbum'
    );
