import type { LinkService, PlaylistLink, SharedInfo, SmartRules, UserPlaylist } from '../types';
import type { StoredTrack, StoredUserPlaylist } from './stored';
import { decodeTrack, encodeTrack } from './wire';

export const storedPlaylistTracks = (raw: StoredUserPlaylist): StoredTrack[] =>
    Array.isArray(raw.tracks)
        ? raw.tracks.filter((track: StoredTrack | null) => track && typeof track === 'object' && track.id != null)
        : [];

const decodeSmart = (raw: unknown): SmartRules | undefined => {
    if (!raw || typeof raw !== 'object') return undefined;
    const smart = raw as Partial<SmartRules>;
    return Array.isArray(smart.rules) ? (smart as SmartRules) : undefined;
};

const decodeShared = (raw: unknown): SharedInfo | undefined => {
    if (!raw || typeof raw !== 'object') return undefined;
    const shared = raw as Partial<SharedInfo>;
    if (typeof shared.account !== 'string' || !Array.isArray(shared.members)) return undefined;
    return {
        account: shared.account,
        owner: Boolean(shared.owner),
        rev: Number(shared.rev) || 0,
        invite: shared.invite ?? null,
        members: shared.members,
        addedBy: shared.addedBy ?? {},
    };
};

const LINK_SERVICES: readonly LinkService[] = ['spotify', 'apple', 'youtube', 'deezer', 'tidal'];

const decodeLink = (raw: unknown): PlaylistLink | undefined => {
    if (!raw || typeof raw !== 'object') return undefined;
    const { url, service, seen, missed } = raw as Partial<PlaylistLink>;
    if (typeof url !== 'string' || !service || !LINK_SERVICES.includes(service)) return undefined;
    return {
        url,
        service,
        seen: typeof seen === 'string' ? seen : '',
        missed: typeof missed === 'string' ? missed : '',
    };
};

export const decodeUserPlaylist = (raw: StoredUserPlaylist): UserPlaylist => {
    const tracks = storedPlaylistTracks(raw).map(decodeTrack);
    const smart = decodeSmart(raw.smart);
    const shared = decodeShared(raw.shared);
    const link = decodeLink(raw.link);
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
        ...(smart && { smart }),
        ...(shared && { shared }),
        ...(link && { link }),
    };
};

export const encodeUserPlaylist = (playlist: UserPlaylist): StoredUserPlaylist => ({
    ...playlist,
    tracks: playlist.tracks.map(encodeTrack),
    numberOfTracks: playlist.tracks.length,
});
