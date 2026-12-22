import type { UserPlaylist } from '../types';
import type { StoredTrack, StoredUserPlaylist } from './stored';
import { decodeTrack, encodeTrack } from './wire';

export const storedPlaylistTracks = (raw: StoredUserPlaylist): StoredTrack[] =>
    Array.isArray(raw.tracks)
        ? raw.tracks.filter((track: StoredTrack | null) => track && typeof track === 'object' && track.id != null)
        : [];

export const decodeUserPlaylist = (raw: StoredUserPlaylist): UserPlaylist => {
    const tracks = storedPlaylistTracks(raw).map(decodeTrack);
    return {
        id: String(raw.id),
        name: raw.name || 'Untitled Playlist',
        description: raw.description ?? '',
        cover: raw.cover ?? null,
        tracks,
        createdAt: Number(raw.createdAt) || 0,
        updatedAt: Number(raw.updatedAt) || Number(raw.createdAt) || 0,
        numberOfTracks: tracks.length || Number(raw.numberOfTracks) || 0,
        images: Array.isArray(raw.images) ? raw.images : [],
        isPublic: Boolean(raw.isPublic),
    };
};

export const encodeUserPlaylist = (playlist: UserPlaylist): StoredUserPlaylist => ({
    ...playlist,
    tracks: playlist.tracks.map(encodeTrack),
    numberOfTracks: playlist.tracks.length,
});
