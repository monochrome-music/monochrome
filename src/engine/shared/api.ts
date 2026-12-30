import { i18n } from '@/i18n';
import { authApi } from '../accounts/client';
import { ApiError } from '../api/errors';
import type { StoredTrack } from '../storage/stored';
import { decodeTrack, encodeTrack } from '../storage/wire';
import type { Id, PlaylistMember, UserPlaylist } from '../types';
import type { SharedOp } from './ops';

const ROOT = '/api/shared';
const MAX_OPS = 500;

export interface SharedDoc {
    id: Id;
    name: string;
    description: string;
    cover: string | null;
    isPublic: boolean;
    rev: number;
    created: string;
    updated: string;
    owner: boolean;
    invite: string | null;
    members: (PlaylistMember & { joined: string })[];
    tracks: { track: StoredTrack; addedBy: Id | null; addedAt: string }[];
}

export interface InvitePreview {
    id: Id | null;
    name: string;
    description: string;
    cover: string | null;
    ownerName: string | null;
    yourName: string | null;
    numberOfTracks: number;
    members: number;
}

const time = (value: string | undefined): number => Date.parse((value ?? '').replace(' ', 'T')) || Date.now();

export const sharedFromDoc = (doc: SharedDoc, account: Id): UserPlaylist => {
    const rows = doc.tracks.filter(({ track }) => track?.id != null);
    return {
        id: doc.id,
        name: doc.name,
        description: doc.description,
        cover: doc.cover,
        tracks: rows.map(({ track, addedAt }) => ({ ...decodeTrack(track), addedAt: time(addedAt) })),
        createdAt: time(doc.owner ? doc.created : doc.members.find((member) => member.you)?.joined),
        updatedAt: time(doc.updated),
        numberOfTracks: rows.length,
        images: [],
        isPublic: doc.isPublic,
        shared: {
            account,
            owner: doc.owner,
            rev: doc.rev,
            invite: doc.invite,
            members: doc.members.map(({ id, owner, you, name, username, avatar }) => ({
                id,
                owner,
                you,
                name,
                username,
                avatar,
            })),
            addedBy: Object.fromEntries(
                rows.flatMap(({ track, addedBy }) => (addedBy ? [[String(track.id), addedBy]] : []))
            ),
        },
    };
};

const explain = (error: unknown): unknown => {
    if (error instanceof ApiError) {
        if (error.status === 401) return new Error(i18n.t('engine.library.shared.signIn'));
        if (error.status === 403) return new Error(i18n.t('engine.library.shared.ownerOnly'));
        return error;
    }
    return error instanceof TypeError ? new Error(i18n.t('engine.library.shared.offline')) : error;
};

const call = async <T>(path: string, method = 'GET', body?: unknown): Promise<T> => {
    try {
        return await authApi<T>(ROOT + path, {
            method,
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
    } catch (error) {
        throw explain(error);
    }
};

const at = (id: Id, rest = '') => `/${encodeURIComponent(id)}${rest}`;

export const isGone = (error: unknown): boolean => error instanceof ApiError && error.status === 404;

export const listShared = (): Promise<{ playlists: { id: Id; rev: number }[]; yourName: string | null }> => call('');

export const fetchShared = (id: Id): Promise<SharedDoc> => call(at(id));

export const createShared = (playlist: UserPlaylist, displayName?: string): Promise<SharedDoc> =>
    call('', 'POST', {
        id: playlist.id,
        name: playlist.name,
        description: playlist.description,
        cover: playlist.cover ?? '',
        isPublic: playlist.isPublic,
        tracks: playlist.tracks.map(encodeTrack),
        ...(displayName && { displayName }),
    });

export const sendOps = async (id: Id, ops: readonly SharedOp[]): Promise<SharedDoc> => {
    let doc: SharedDoc | undefined;
    for (let start = 0; start < ops.length || !doc; start += MAX_OPS)
        doc = await call<SharedDoc>(at(id), 'PATCH', { ops: ops.slice(start, start + MAX_OPS) });
    return doc;
};

export const deleteShared = (id: Id): Promise<unknown> => call(at(id), 'DELETE');

export const leaveShared = (id: Id): Promise<unknown> => call(at(id, '/members/me'), 'DELETE');

export const removeMember = (id: Id, member: Id): Promise<SharedDoc> =>
    call(at(id, `/members/${encodeURIComponent(member)}`), 'DELETE');

export const setInvite = (id: Id, on: boolean): Promise<SharedDoc> =>
    call(at(id, `/invite${on ? '' : '?off=1'}`), 'POST');

export const previewInvite = (code: string): Promise<InvitePreview> => call(`/invite/${encodeURIComponent(code)}`);

export const acceptInvite = (code: string, displayName?: string): Promise<SharedDoc> =>
    call(`/invite/${encodeURIComponent(code)}`, 'POST', displayName ? { displayName } : undefined);
