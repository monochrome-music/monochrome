import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/errors';
import { exportLibrary, importLibrary } from '../storage/backup';
import { closeDatabase, setDatabaseName } from '../storage/idb';
import {
    addTracksToPlaylist,
    createPlaylist,
    deletePlaylist,
    forgetSharedExcept,
    getPlaylist,
    getPlaylists,
    saveShared,
    sharePlaylist,
    updatePlaylist,
} from '../storage/playlists';
import type { SharedDoc } from './api';

const authApi = vi.hoisted(() => vi.fn());
vi.mock('../accounts/client', () => ({ authApi }));

const ID = 'shared-playlist-1';
const DAY = '2026-12-01 10:00:00.000Z';

const doc = (rev: number, ids: string[] = [], extra: Partial<SharedDoc> = {}): SharedDoc => ({
    id: ID,
    name: 'Road trip',
    description: '',
    cover: null,
    isPublic: false,
    rev,
    created: DAY,
    updated: DAY,
    owner: true,
    invite: 'code',
    members: [{ id: 'm1', owner: true, you: true, name: 'Ann', username: null, avatar: null, joined: DAY }],
    tracks: ids.map((id) => ({ track: { id, title: id }, addedBy: 'm1', addedAt: DAY })),
    ...extra,
});

const sent = () => {
    const [path, init] = authApi.mock.calls.at(-1) as [string, { method: string; body?: string }];
    return { path, method: init.method, body: init.body ? (JSON.parse(init.body) as Record<string, unknown>) : null };
};

let run = 0;
beforeEach(async () => {
    await closeDatabase();
    setDatabaseName(`shared-${++run}`);
    authApi.mockReset();
});

describe('shared playlists', () => {
    it('turns an own playlist into a shared one with the same id', async () => {
        const own = await createPlaylist('Road trip');
        authApi.mockResolvedValue(doc(1, ['1'], { id: own.id }));
        const next = await sharePlaylist(own.id, 'user');
        expect(sent()).toMatchObject({ path: '/api/shared', method: 'POST', body: { id: own.id } });
        expect(next.shared).toMatchObject({ rev: 1, invite: 'code', addedBy: { '1': 'm1' } });
        expect((await getPlaylist(own.id))?.shared?.owner).toBe(true);
    });

    it('keeps the newest version when answers arrive out of order', async () => {
        await saveShared(doc(5, ['1', '2']), 'user');
        await saveShared(doc(4, ['1']), 'user');
        expect((await getPlaylist(ID))?.numberOfTracks).toBe(2);
    });

    it('sends edits as changes and keeps the local copy when that fails', async () => {
        const playlist = await saveShared(doc(1, ['1', '2', '3']), 'user');
        const [first, second, third] = playlist.tracks;
        authApi.mockResolvedValue(doc(2, ['3', '1']));
        await updatePlaylist(ID, { tracks: [third!, first!] });
        const ops = sent().body?.ops as { op: string }[];
        expect(ops[0]).toEqual({ op: 'remove', ids: ['2'] });
        expect(ops.slice(1)).toMatchObject([{ op: 'move' }]);
        authApi.mockRejectedValue(new TypeError('offline'));
        await expect(addTracksToPlaylist(ID, [second!])).rejects.toThrow();
        expect((await getPlaylist(ID))?.tracks.map((track) => track.id)).toEqual(['3', '1']);
    });

    it('leaves as a member, and forgets a playlist that is already gone', async () => {
        await saveShared(doc(1, [], { owner: false }), 'user');
        authApi.mockRejectedValue(new ApiError('gone', 404, ''));
        await deletePlaylist(ID);
        expect(sent()).toMatchObject({ path: `/api/shared/${ID}/members/me`, method: 'DELETE' });
        expect(await getPlaylists()).toEqual([]);
    });

    it('survives a cloud reload but not another account', async () => {
        await saveShared(doc(1, ['1']), 'user');
        const own = { id: 'own', name: 'Mine', tracks: [] };
        await importLibrary({ user_playlists: [own] }, { clear: true, keepShared: true });
        expect((await getPlaylists()).map(({ id }) => id).sort()).toEqual(['own', ID]);
        await forgetSharedExcept('someone else');
        expect((await getPlaylists()).map(({ id }) => id)).toEqual(['own']);
    });

    it('comes back from a backup file as a separate private playlist', async () => {
        await saveShared(doc(1, ['1']), 'user');
        await importLibrary(JSON.parse(JSON.stringify(await exportLibrary())) as Record<string, unknown>);
        const copy = await getPlaylist(`copy-${ID}`);
        expect(copy?.name).toBe('Road trip');
        expect(copy?.shared).toBeUndefined();
        expect((await getPlaylist(ID))?.shared).toBeDefined();
    });
});
