import type { Copyright, FavoriteKind, TrackerInfo } from '../types';

export type Key = string | number;

export interface StoredArtistRef {
    id?: Key;
    name?: string | null;
    picture?: string | null;
}

export interface StoredAlbumRef {
    id?: Key;
    title?: string | null;
    cover?: string | null;
    releaseDate?: string | null;
    label?: string | null;
    copyright?: string | null;
    artist?: StoredArtistRef | null;
    numberOfTracks?: number | null;
}

export interface StoredTrack {
    id: Key;
    addedAt?: number;
    title?: string | null;
    duration?: number | null;
    explicit?: boolean;
    artist?: StoredArtistRef | null;
    artists?: StoredArtistRef[];
    album?: StoredAlbumRef | null;
    copyright?: string | null;
    copyrights?: Copyright[];
    isrc?: string | null;
    trackNumber?: number | null;
    discNumber?: number | null;
    volumeNumber?: number | null;
    version?: string | null;
    audioQuality?: string | null;
    recordingId?: string | null;
    unavailable?: boolean;
    isTracker?: boolean | null;
    trackerInfo?: Partial<TrackerInfo> | null;
    audioUrl?: string | null;
    isPodcast?: boolean | null;
    enclosureUrl?: string | null;
    enclosureType?: string | null;
    feedId?: Key | null;
    publishedAt?: number | null;
    type?: string;
}

export interface StoredAlbum {
    id: Key;
    addedAt?: number;
    title?: string | null;
    cover?: string | null;
    releaseDate?: string | null;
    explicit?: boolean;
    artist?: StoredArtistRef | null;
    artists?: StoredArtistRef[];
    type?: string | null;
    numberOfTracks?: number | null;
    label?: string | null;
    copyright?: string | null;
    upc?: string | null;
}

export interface StoredArtist {
    id: Key;
    addedAt?: number;
    name?: string | null;
    picture?: string | null;
}

export interface StoredPlaylist {
    uuid: Key;
    addedAt?: number;
    title?: string | null;
    description?: string | null;
    image?: string | null;
    numberOfTracks?: number | null;
    user?: { name?: string | null } | null;
}

export interface StoredMix {
    id: Key;
    addedAt?: number;
    title?: string | null;
    subTitle?: string | null;
    description?: string | null;
    mixType?: string | null;
    cover?: string | null;
}

export interface StoredVideo {
    id: Key;
    addedAt?: number;
    type?: 'video';
    title?: string | null;
    duration?: number | null;
    image?: string | null;
    artist?: StoredArtistRef | null;
    artists?: StoredArtistRef[];
}

export interface StoredUserPlaylist {
    id: Key;
    name?: string | null;
    description?: string | null;
    cover?: string | null;
    tracks?: StoredTrack[];
    createdAt?: number;
    updatedAt?: number;
    numberOfTracks?: number;
    images?: string[];
    isPublic?: boolean;
    smart?: unknown;
    shared?: unknown;
    link?: unknown;
}

export interface StoredItems {
    track: StoredTrack;
    album: StoredAlbum;
    artist: StoredArtist;
    playlist: StoredPlaylist;
    mix: StoredMix;
    video: StoredVideo;
}

export type Stored<K extends FavoriteKind = FavoriteKind> = StoredItems[K];
