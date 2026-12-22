import { ApiError } from '../api/errors';
import { collageImages } from '../storage/playlists';
import type { Stored, StoredTrack, StoredUserPlaylist } from '../storage/stored';
import { decodeItem, decodeTrack } from '../storage/wire';
import { decodeUserPlaylist } from '../storage/wire-playlists';
import type { Profile, ProfilePrivacy, PublicProfile, UserPlaylist } from '../types';
import { authApi } from './client';
import {
    cloudSessionSignal,
    dedupeRecords,
    fetchCloudRecord,
    parseField,
    updateCachedProfile,
    type RawProfile,
} from './cloud';

interface RawPublicPlaylist {
    id?: string;
    client_id?: string;
    name?: string | null;
    description?: string | null;
    cover_url?: string | null;
    created?: string | number;
    updated?: string | number;
    tracks?: { item_id?: string | number; item_type?: string; metadata?: Partial<StoredTrack> }[];
}

const privacy = (value: unknown): ProfilePrivacy => (value === 'private' ? 'private' : 'public');

const toProfile = (raw: RawProfile): Profile => {
    const nested = parseField<{ playlists?: unknown; lastfm?: unknown }>(raw.privacy, {});
    const albums = parseField<(Stored<'album'> & { description?: string | null })[]>(raw.favorite_albums, []);
    return {
        username: raw.username ?? '',
        displayName: raw.display_name ?? '',
        avatarUrl: raw.avatar_url ?? null,
        banner: raw.banner ?? raw.banner_url ?? null,
        status: raw.status ?? '',
        about: raw.about ?? '',
        website: raw.website ?? '',
        privacy: {
            playlists: privacy(raw.privacy_playlists ?? nested.playlists),
            lastfm: privacy(raw.privacy_lastfm ?? nested.lastfm),
        },
        lastfmUsername: raw.lastfm_username ?? null,
        librefmUsername: raw.librefm_username ?? null,
        sonosphereUsername: raw.sonosphere_username || null,
        favoriteAlbums: Array.isArray(albums)
            ? albums
                  .filter((a) => a?.id)
                  .map((a) => ({ ...decodeItem('album', a), description: a.description || null }))
            : [],
    };
};

const toWire = (patch: Partial<Profile>): RawProfile => {
    const wire: RawProfile = {};
    if (patch.username !== undefined) wire.username = patch.username;
    if (patch.displayName !== undefined) wire.display_name = patch.displayName;
    if (patch.avatarUrl !== undefined) wire.avatar_url = patch.avatarUrl;
    if (patch.banner !== undefined) wire.banner_url = patch.banner;
    if (patch.status !== undefined) wire.status = patch.status;
    if (patch.about !== undefined) wire.about = patch.about;
    if (patch.website !== undefined) wire.website = patch.website;
    if (patch.lastfmUsername !== undefined) wire.lastfm_username = patch.lastfmUsername;
    if (patch.librefmUsername !== undefined) wire.librefm_username = patch.librefmUsername;
    if (patch.sonosphereUsername !== undefined) wire.sonosphere_username = patch.sonosphereUsername;
    if (patch.privacy) {
        wire.privacy_playlists = patch.privacy.playlists;
        wire.privacy_lastfm = patch.privacy.lastfm;
    }
    if (patch.favoriteAlbums) {
        wire.favorite_albums = patch.favoriteAlbums.map((a) => ({
            id: a.id,
            title: a.title,
            cover: a.cover,
            releaseDate: a.releaseDate,
            artist: { id: a.artist.id, name: a.artist.name },
            type: a.type,
            numberOfTracks: a.numberOfTracks,
            description: a.description,
        }));
    }
    return wire;
};

export const getMyProfile = async (): Promise<Profile> => {
    const signal = cloudSessionSignal();
    const { profile } = await fetchCloudRecord();
    signal.throwIfAborted();
    return toProfile(profile);
};

export const updateProfile = async (patch: Partial<Profile>): Promise<Profile> => {
    const signal = cloudSessionSignal();
    const updated = await authApi<RawProfile>('/api/me/profile', {
        method: 'PATCH',
        body: JSON.stringify(toWire(patch)),
        signal,
    });
    signal.throwIfAborted();
    updateCachedProfile({ ...updated, banner: updated.banner_url ?? null });
    return toProfile(updated);
};

const nullIfMissing = async <T>(load: () => Promise<T>): Promise<T | null> => {
    try {
        return await load();
    } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
    }
};

const loadProfile = async (username: string): Promise<PublicProfile> => {
    const raw = await authApi<RawProfile>(`/api/users/${encodeURIComponent(username)}`);
    const playlists = Object.values(dedupeRecords<StoredUserPlaylist>(parseField(raw.user_playlists, {})));
    return { ...toProfile(raw), playlists: playlists.map(decodeUserPlaylist) };
};

export const getProfile = (username: string): Promise<PublicProfile | null> =>
    nullIfMissing(() => loadProfile(username));

export const isUsernameTaken = async (username: string): Promise<boolean> => (await getProfile(username)) !== null;

const loadPublicPlaylist = async (uuid: string): Promise<UserPlaylist> => {
    const raw = await authApi<RawPublicPlaylist>(`/api/public/playlists/${encodeURIComponent(uuid)}`);
    const tracks = (raw.tracks ?? []).flatMap((t) =>
        t.item_id === undefined ? [] : [decodeTrack({ ...t.metadata, id: t.item_id, type: t.item_type })]
    );
    const cover = raw.cover_url || null;
    const created = Date.parse(String(raw.created ?? '')) || 0;
    return {
        id: raw.client_id || raw.id || uuid,
        name: raw.name || 'Untitled Playlist',
        description: raw.description ?? '',
        cover,
        tracks,
        createdAt: created,
        updatedAt: Date.parse(String(raw.updated ?? '')) || created,
        numberOfTracks: tracks.length,
        images: cover ? [] : collageImages(tracks),
        isPublic: true,
    };
};

export const getPublicPlaylist = (uuid: string): Promise<UserPlaylist | null> =>
    nullIfMissing(() => loadPublicPlaylist(uuid));
