import { i18n } from '@/i18n';
import { uuid } from '@/lib/id';
import { createShared, deleteShared, isGone, leaveShared, sendOps, sharedFromDoc, type SharedDoc } from '../shared/api';
import { diffTracks, type SharedOp } from '../shared/ops';
import type { Id, PlaylistLink, SmartRules, Track, UserPlaylist } from '../types';
import { emitLibraryChange } from './events';
import { deleteOne, getAll, getOne, putOne, request, transact } from './idb';
import type { StoredTrack, StoredUserPlaylist } from './stored';
import { encodeTrack } from './wire';
import { decodeUserPlaylist, encodeUserPlaylist, storedPlaylistTracks } from './wire-playlists';

const STORE = 'user_playlists';

type PlaylistPatch = Partial<Pick<UserPlaylist, 'name' | 'description' | 'cover' | 'tracks' | 'isPublic' | 'smart'>>;

interface CreatePlaylistOptions {
    cover?: string | null;
    description?: string;
    smart?: SmartRules;
    link?: PlaylistLink;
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

const added = (tracks: readonly Track[], addedAt = Date.now()): Track[] =>
    tracks.map((track) => ({ ...track, addedAt }));

const draftPlaylist = (
    name: string,
    tracks: readonly Track[],
    { cover = null, description = '', smart, link }: CreatePlaylistOptions = {},
    now = Date.now()
): UserPlaylist => ({
    id: uuid(),
    name,
    description,
    cover,
    tracks: added(uniqueTracks(tracks), now),
    createdAt: now,
    updatedAt: now,
    numberOfTracks: 0,
    images: [],
    isPublic: false,
    ...(smart && { smart }),
    ...(link && { link }),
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

export const saveShared = async (doc: SharedDoc, account: Id): Promise<UserPlaylist> => {
    const incoming = sharedFromDoc(doc, account);
    const next = await transact(STORE, 'readwrite', async (tx) => {
        const store = tx.objectStore(STORE);
        const raw = await request(store.get(doc.id) as IDBRequest<StoredUserPlaylist | undefined>);
        const known = raw && decodeUserPlaylist(raw);
        if (known?.shared?.account === account && known.shared.rev > doc.rev) return known;
        const fresh = withMetadata({
            ...incoming,
            ...(known && incoming.shared?.owner && { createdAt: known.createdAt }),
            ...(known?.link && incoming.shared?.owner && { link: known.link }),
        });
        store.put(encodeUserPlaylist(fresh));
        return fresh;
    });
    emitLibraryChange({ type: 'playlist', action: 'update', playlist: next, local: true });
    return next;
};

export const sharedRevisions = async (): Promise<{ id: Id; rev: number; account: Id }[]> =>
    (await getAll<StoredUserPlaylist>(STORE)).flatMap((raw) => {
        const { shared } = decodeUserPlaylist({ ...raw, tracks: undefined });
        return shared ? [{ id: String(raw.id), rev: shared.rev, account: shared.account }] : [];
    });

export const forgetShared = async (id: Id): Promise<void> => {
    const playlist = await getPlaylist(id);
    if (!playlist?.shared) return;
    await deleteOne(STORE, id);
    emitLibraryChange({ type: 'playlist', action: 'delete', playlist, local: true });
};

export const forgetSharedExcept = async (account: Id | null): Promise<void> => {
    for (const row of await sharedRevisions()) if (row.account !== account) await forgetShared(row.id);
};

const editShared = async (playlist: UserPlaylist, ops: readonly SharedOp[]): Promise<UserPlaylist> =>
    playlist.shared && ops.length ? saveShared(await sendOps(playlist.id, ops), playlist.shared.account) : playlist;

export const sharePlaylist = async (id: Id, account: Id, displayName?: string): Promise<UserPlaylist> =>
    saveShared(await createShared(await requirePlaylist(id), displayName), account);

const savePlaylist = (playlist: UserPlaylist): Promise<UserPlaylist> =>
    save({ ...playlist, updatedAt: Date.now() }, 'update');

const detailOps = ({ name, description, cover, isPublic }: PlaylistPatch): SharedOp[] => {
    const edit = {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(cover !== undefined && { cover: cover ?? '' }),
        ...(isPublic !== undefined && { isPublic }),
    };
    return Object.keys(edit).length ? [{ op: 'edit', ...edit }] : [];
};

export const updatePlaylist = async (id: Id, patch: PlaylistPatch): Promise<UserPlaylist> => {
    const playlist = await requirePlaylist(id);
    if (!playlist.shared) return savePlaylist({ ...playlist, ...patch });
    const tracks = patch.tracks ? diffTracks(playlist.tracks, patch.tracks) : [];
    return editShared(playlist, [...detailOps(patch), ...tracks]);
};

export const arrangeTracks = async (id: Id, from: readonly Track[], to: Track[]): Promise<UserPlaylist> => {
    const playlist = await requirePlaylist(id);
    return playlist.shared ? editShared(playlist, diffTracks(from, to)) : updatePlaylist(id, { tracks: to });
};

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
    if (playlist.shared)
        return tracks.length ? editShared(playlist, [{ op: 'add', tracks: tracks.map(encodeTrack) }]) : playlist;
    const merged = uniqueTracks([...playlist.tracks, ...added(tracks)]);
    return merged.length === playlist.tracks.length ? playlist : savePlaylist({ ...playlist, tracks: merged });
};

const saveLink = async (playlist: UserPlaylist, link: PlaylistLink | undefined): Promise<UserPlaylist> => {
    if (!playlist.shared) return savePlaylist({ ...playlist, link });
    const next = { ...playlist, link };
    await putOne(STORE, encodeUserPlaylist(next));
    emitLibraryChange({ type: 'playlist', action: 'update', playlist: next, local: true });
    return next;
};

export const addLinkedTracks = async (id: Id, tracks: readonly Track[], link: PlaylistLink): Promise<number> => {
    const playlist = await getPlaylist(id);
    if (playlist?.link?.url !== link.url) return 0;
    const have = new Set(playlist.tracks.map((track) => track.id));
    const fresh = uniqueTracks(tracks).filter((track) => !have.has(track.id));
    if (playlist.shared) await saveLink(fresh.length ? await addTracksToPlaylist(id, fresh) : playlist, link);
    else await saveLink({ ...playlist, tracks: [...playlist.tracks, ...added(fresh)] }, link);
    return fresh.length;
};

export const unlinkPlaylist = async (id: Id): Promise<UserPlaylist> => saveLink(await requirePlaylist(id), undefined);

export const removeTrackFromPlaylist = async (id: Id, trackId: Id): Promise<UserPlaylist> => {
    const playlist = await requirePlaylist(id);
    if (playlist.shared) return editShared(playlist, [{ op: 'remove', ids: [trackId] }]);
    return savePlaylist({ ...playlist, tracks: playlist.tracks.filter((t) => t.id !== trackId) });
};

export const deletePlaylist = async (id: Id): Promise<void> => {
    const playlist = await getPlaylist(id);
    if (playlist?.shared) {
        await (playlist.shared.owner ? deleteShared(id) : leaveShared(id)).catch((error: unknown) => {
            if (!isGone(error)) throw error;
        });
    }
    await deleteOne(STORE, id);
    if (playlist) emitLibraryChange({ type: 'playlist', action: 'delete', playlist });
};
