import type { Album, AlbumPage, Artist, ArtistPage, Track } from '../types';
import { LruCache } from './cache';

const tracks = new LruCache<string, Track>(2000);
const albums = new LruCache<string, Album>(1000);
const artists = new LruCache<string, Artist>(500);
const albumPages = new LruCache<string, AlbumPage>(100);
const artistPages = new LruCache<string, ArtistPage>(50);

export const rememberTrack = (track: Track): void => {
    if (track.id) tracks.set(track.id, track);
};

export const rememberAlbum = (album: Album): void => {
    if (album.id) albums.set(album.id, album);
};

export const rememberArtist = (artist: Artist): void => {
    if (artist.id) artists.set(artist.id, artist);
};

export const cachedTrack = (id: string): Track | undefined => tracks.get(id);

export const pageCache = { albums: albumPages, artists: artistPages };

export const clearEntityCache = (): void => {
    tracks.clear();
    albums.clear();
    artists.clear();
    albumPages.clear();
    artistPages.clear();
};
