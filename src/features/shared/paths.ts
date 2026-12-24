import { imageUrl } from '@/engine/api/images';
import type { ArtistRef, Id, Track } from '@/engine/types';

export const albumPath = (id: Id): string => `/album/${id}`;
export const artistPath = (id: Id): string => `/artist/${id}`;
export const userPlaylistPath = (id: Id): string => `/userplaylist/${id}`;
export const trackPath = (id: Id): string => `/track/${id}`;
export const podcastPath = (feedId: Id): string => `/podcasts/${feedId}`;
export const unreleasedPath = (sheetId: string, era?: string): string =>
    era ? `/unreleased/${sheetId}/${encodeURIComponent(era)}` : `/unreleased/${sheetId}`;

export const coverSrc = (id: string | null | undefined, size = 320): string | null => (id ? imageUrl(id, size) : null);

export const trackArtists = (track: Track): readonly ArtistRef[] =>
    track.artists.length ? track.artists : [track.artist];

export const trackTitle = (track: Track): string => (track.version ? `${track.title} (${track.version})` : track.title);

export const trackLinkPath = (track: Track): string | null =>
    track.source.type === 'podcast' ? null : trackPath(track.id);

export const trackAlbumPath = (track: Track): string | null => {
    const { source } = track;
    if (source.type === 'tracker') return unreleasedPath(source.tracker.sheetId, source.tracker.era);
    if (source.type === 'podcast') return podcastPath(source.feedId);
    return track.album?.id ? albumPath(track.album.id) : null;
};

export const trackArtistPath = (track: Track, artist: ArtistRef): string | null => {
    const { source } = track;
    if (source.type === 'tracker') return unreleasedPath(source.tracker.sheetId);
    if (source.type === 'podcast') return podcastPath(source.feedId);
    return artist.id ? artistPath(artist.id) : null;
};

export const invitePath = (code: string): string => `/join/${encodeURIComponent(code)}`;
