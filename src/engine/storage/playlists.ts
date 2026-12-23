import { i18n } from '@/i18n';
import { uuid } from '@/lib/id';
import type { Id, SmartRules, Track, UserPlaylist } from '../types';
import { emitLibraryChange } from './events';
import { deleteOne, getAll, getOne, putOne, transact } from './idb';
import type { StoredTrack, StoredUserPlaylist } from './stored';
import { decodeUserPlaylist, encodeUserPlaylist, storedPlaylistTracks } from './wire-playlists';

const STORE = 'user_playlists';

type PlaylistPatch = Partial<Pick<UserPlaylist, 'name' | 'description' | 'cover' | 'tracks' | 'isPublic' | 'smart'>>;

interface CreatePlaylistOptions {
    cover?: string | null;
    description?: string;
    smart?: SmartRules;
}

export const collageImages = (tracks: readonly Pick<StoredTrack, 'album'>[]): string[] => {
    const covers = new Set<string>();
    for (const track of tracks) {
        const cover = track.album?.id != null && track.album.cover;
        if (cover) covers.add(cover);
        if (covers.size >= 4) break;
    }
    return [...covers];
};

const withMetadata = (playlist: UserPlaylist): UserPlaylist => ({
    ...playlist,
    numberOfTracks: playlist.tracks.length,
    images: playlist.cover ? [] : collageImages(playlist.tracks),
});

const save = async (playlist: UserPlaylist, action: 'create' | 'update'): Promise<UserPlaylist> => {
    const next = withMetadata(playlist);
    await putOne(STORE, encodeUserPlaylist(next));
    emitLibraryChange({ type: 'playlist', action, playlist: next });
    return next;
};

const requirePlaylist = async (id: Id): Promise<UserPlaylist> => {
    const playlist = await getPlaylist(id);
    if (!playlist) throw new Error(i18n.t('engine.library.playlistNotFound'));
    return playlist;
};

const uniqueTracks = (tracks: readonly Track[]): Track[] => {
    const seen = new Set<string>();
    return tracks.filter((track) => {
        if (seen.has(track.id)) return false;
        seen.add(track.id);
        return true;
    });
};

const draftPlaylist = (
    name: string,
    tracks: readonly Track[],
    { cover = null, description = '', smart }: CreatePlaylistOptions = {},
    now = Date.now()
): UserPlaylist => ({
    id: uuid(),
    name,
    description,
    cover,
    tracks: uniqueTracks(tracks),
    createdAt: now,
    updatedAt: now,
    numberOfTracks: 0,
    images: [],
    isPublic: false,
    ...(smart && { smart }),
});

export const createPlaylist = (
    name: string,
    tracks: readonly Track[] = [],
    options?: CreatePlaylistOptions
): Promise<UserPlaylist> => save(draftPlaylist(name, tracks, options), 'create');

export const createPlaylists = async (lists: Iterable<readonly [string, readonly Track[]]>): Promise<void> => {
    const now = Date.now();
    const rows = [...lists].map(([name, tracks], index) =>
        encodeUserPlaylist(withMetadata(draftPlaylist(name, tracks, {}, now - index)))
    );
    await transact(STORE, 'readwrite', (tx) => {
        for (const row of rows) tx.objectStore(STORE).put(row);
    });
};

export const getPlaylist = async (id: Id): Promise<UserPlaylist | undefined> => {
    const raw = await getOne<StoredUserPlaylist>(STORE, id);
    return raw ? decodeUserPlaylist(raw) : undefined;
};

const listing = (raw: StoredUserPlaylist, includeTracks: boolean): UserPlaylist => {
    // A listing only needs track IDs and artwork, even for old rows without cached metadata.
    const playlist = decodeUserPlaylist(includeTracks ? raw : { ...raw, tracks: undefined });
    const tracks = includeTracks ? playlist.tracks : storedPlaylistTracks(raw);
    if (!playlist.cover && !playlist.images.length) playlist.images = collageImages(tracks);
    playlist.numberOfTracks = tracks.length || playlist.numberOfTracks;
    return playlist;
};

export const getPlaylists = async ({ includeTracks = false } = {}): Promise<UserPlaylist[]> => {
    const raw = await getAll<StoredUserPlaylist>(STORE);
    return raw.map((p) => listing(p, includeTracks)).sort((a, b) => b.createdAt - a.createdAt);
};

const savePlaylist = (playlist: UserPlaylist): Promise<UserPlaylist> =>
    save({ ...playlist, updatedAt: Date.now() }, 'update');

export const updatePlaylist = async (id: Id, patch: PlaylistPatch): Promise<UserPlaylist> =>
    savePlaylist({ ...(await requirePlaylist(id)), ...patch });

export const saveSmartTracks = async (playlist: UserPlaylist, tracks: Track[]): Promise<UserPlaylist> => {
    if (playlist.isPublic) return updatePlaylist(playlist.id, { tracks });
    const next = withMetadata({ ...playlist, tracks });
    await putOne(STORE, encodeUserPlaylist(next));
    emitLibraryChange({ type: 'playlist', action: 'update', playlist: next, local: true });
    return next;
};

export const addTracksToPlaylist = async (id: Id, tracks: readonly Track[]): Promise<UserPlaylist> => {
    const playlist = await requirePlaylist(id);
    if (playlist.smart) return playlist;
    const merged = uniqueTracks([...playlist.tracks, ...tracks]);
    return merged.length === playlist.tracks.length ? playlist : savePlaylist({ ...playlist, tracks: merged });
};

export const removeTrackFromPlaylist = async (id: Id, trackId: Id): Promise<UserPlaylist> => {
    const playlist = await requirePlaylist(id);
    return savePlaylist({ ...playlist, tracks: playlist.tracks.filter((t) => t.id !== trackId) });
};

export const deletePlaylist = async (id: Id): Promise<void> => {
    const playlist = await getPlaylist(id);
    await deleteOne(STORE, id);
    if (playlist) emitLibraryChange({ type: 'playlist', action: 'delete', playlist });
};
