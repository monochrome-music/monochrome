import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emitLibraryChange } from '../storage/events';
import { addFavorites } from '../storage/favorites';
import { request, transact } from '../storage/idb';
import { decodeTrack } from '../storage/wire';
import { dataApi } from './client';
import { fetchCloudRecord, forgetCloudRecord, patchCloudRecord, type RawSync } from './cloud';
import { readSync, writeSync } from './pocketbase';
import { startCloudSync } from './sync';

let cloud: RawSync;
const writes: Record<string, unknown>[] = [];

vi.mock('./client', () => ({ dataApi: vi.fn(async () => null) }));
vi.mock('./pocketbase', () => ({
    readSync: vi.fn(async () => structuredClone(cloud)),
    writeSync: vi.fn(async (patch: Record<string, unknown>) => {
        writes.push(patch);
        cloud = { ...cloud, ...structuredClone(patch) };
        return structuredClone(cloud);
    }),
}));

const song = (id: string, extra = {}) => ({ id, title: id, type: 'track', addedAt: 1, ...extra });
const library = (...items: { id: string }[]) => ({
    tracks: Object.fromEntries(items.map((item) => [item.id, item])),
});
const ids = async () => {
    const { exportLibrary } = await import('../storage/backup');
    return (await exportLibrary()).favorites_tracks.map((track) => String(track.id)).sort();
};
const seed = async (...items: { id: string }[]) => {
    const { importLibrary } = await import('../storage/backup');
    await transact('favorites_tracks', 'readwrite', (tx) => request(tx.objectStore('favorites_tracks').clear()));
    await importLibrary({ favorites_tracks: items } as never, { clear: true });
};

beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    writes.length = 0;
    cloud = { appUserId: 'u1', library: {} };
    await seed();
});

afterEach(forgetCloudRecord);

it('a late response cannot repopulate the cache or clear the next session’s request', async () => {
    const first = Promise.withResolvers<RawSync>();
    const second = Promise.withResolvers<RawSync>();
    vi.mocked(readSync).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const previous = fetchCloudRecord();
    forgetCloudRecord();
    const current = fetchCloudRecord();
    expect(vi.mocked(readSync).mock.calls[0]?.[0]?.aborted).toBe(true);
    first.resolve({ appUserId: 'first' });
    await expect(previous).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchCloudRecord()).toBe(current);
    second.resolve({ appUserId: 'second' });
    expect((await current).appUserId).toBe('second');
    expect(readSync).toHaveBeenCalledTimes(2);
});

it('an outstanding write cannot replace the new session’s record', async () => {
    const writing = Promise.withResolvers<RawSync>();
    vi.mocked(writeSync).mockReturnValueOnce(writing.promise);
    await fetchCloudRecord();
    const patch = patchCloudRecord({ history: [] });
    await vi.waitFor(() => expect(writeSync).toHaveBeenCalledOnce());
    forgetCloudRecord();
    cloud = { appUserId: 'second' };
    await fetchCloudRecord();
    writing.resolve({ appUserId: 'first' });
    await expect(patch).rejects.toMatchObject({ name: 'AbortError' });
    expect((await fetchCloudRecord()).appUserId).toBe('second');
});

it('sends a single library patch for a batch of likes', async () => {
    const stop = startCloudSync(vi.fn());
    try {
        await vi.waitFor(() => expect(dataApi).toHaveBeenCalledOnce());
        await addFavorites(
            'track',
            ['one', 'two', 'two'].map((id) => decodeTrack({ id }))
        );
        await vi.waitFor(() => expect(writeSync).toHaveBeenCalledOnce());
        expect(Object.keys(vi.mocked(writeSync).mock.calls[0]![0].library!.tracks)).toEqual(['one', 'two']);
    } finally {
        stop();
    }
});

it('stopping sync cancels migration polling, the active write and queued changes', async () => {
    const writing = Promise.withResolvers<null>();
    vi.mocked(dataApi).mockResolvedValueOnce({ status: 'running' });
    vi.mocked(writeSync).mockReturnValueOnce(writing.promise);
    const onError = vi.fn();
    const stop = startCloudSync(onError);
    try {
        await vi.waitFor(() => expect(dataApi).toHaveBeenCalledOnce());
        emitLibraryChange({ type: 'history', entry: null });
        emitLibraryChange({ type: 'history', entry: null });
        await vi.waitFor(() => expect(writeSync).toHaveBeenCalledOnce());
        stop();
        expect(vi.mocked(dataApi).mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
        expect(vi.mocked(writeSync).mock.calls[0]?.[1]?.aborted).toBe(true);
        writing.resolve(null);
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(writeSync).toHaveBeenCalledOnce();
        expect(onError).not.toHaveBeenCalled();
    } finally {
        stop();
    }
});

describe('mergeCloudLibrary', () => {
    it('uploads songs the cloud has never had', async () => {
        const { mergeCloudLibrary } = await import('./sync');
        await seed(song('a'));
        cloud.library = library(song('b'));
        await mergeCloudLibrary();
        expect(await ids()).toEqual(['a', 'b']);
        expect(writes).toHaveLength(1);
    });

    it('keeps a song deleted on another device deleted', async () => {
        const { mergeCloudLibrary } = await import('./sync');
        cloud.library = library(song('a'), song('b'));
        await mergeCloudLibrary();
        cloud.library = library(song('b'));
        await mergeCloudLibrary();
        expect(await ids()).toEqual(['b']);
        expect(writes).toHaveLength(0);
    });

    it('does not treat another account or an empty cloud as deletions', async () => {
        const { mergeCloudLibrary } = await import('./sync');
        cloud.library = library(song('a'));
        await mergeCloudLibrary();
        cloud = { appUserId: 'u1', library: {} };
        await mergeCloudLibrary();
        expect(await ids()).toEqual(['a']);
        cloud = { appUserId: 'u2', library: library(song('c')) };
        await mergeCloudLibrary();
        expect(await ids()).toEqual(['a', 'c']);
    });

    it('does not bring back an old ID beside its replacement', async () => {
        const { mergeCloudLibrary } = await import('./sync');
        await seed(song('111111111111111111'));
        cloud.library = library(song('x:new', { legacyId: '111111111111111111' }));
        await mergeCloudLibrary();
        expect(await ids()).toEqual(['x:new']);
    });

    it('repairs rounded long ids and drops the rounded copies', async () => {
        const { mergeCloudLibrary } = await import('./sync');
        const exact = '152440329587396608';
        const rounded = String(Number(exact));
        const album = '152440329587396611';
        await seed(song(rounded), song('b', { album: { id: album } }));
        cloud.library = {
            tracks: { [exact]: song(exact), [rounded]: song(rounded) },
            albums: { [rounded]: { id: rounded, title: 'Album' } },
        };
        await mergeCloudLibrary();
        expect(await ids()).toEqual([exact, 'b']);
        const saved = writes[0]?.library as { tracks: object; albums: Record<string, { id: string }> };
        expect(Object.keys(saved.tracks).sort()).toEqual([exact, 'b']);
        expect(saved.albums[album]?.id).toBe(album);
        writes.length = 0;
        await mergeCloudLibrary();
        expect(writes).toHaveLength(0);
    });

    it('takes the record key over a rounded id and leaves ambiguous ids alone', async () => {
        const { mergeCloudLibrary } = await import('./sync');
        const exact = '152440329587396608';
        const rounded = String(Number(exact));
        cloud.library = { tracks: { [exact]: { ...song(exact), id: Number(exact) } } };
        await mergeCloudLibrary();
        expect(await ids()).toEqual([exact]);
        cloud = { appUserId: 'u3', library: library(song(exact), song('152440329587396609'), song(rounded)) };
        await seed();
        await mergeCloudLibrary();
        expect(await ids()).toHaveLength(3);
    });
});
