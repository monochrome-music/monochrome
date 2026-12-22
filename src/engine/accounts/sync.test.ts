import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request, transact } from '../storage/idb';
import type { RawSync } from './cloud';

let cloud: RawSync;
const writes: Record<string, unknown>[] = [];

vi.mock('./client', () => ({ dataApi: async () => null }));
vi.mock('./pocketbase', () => ({
    readSync: async () => structuredClone(cloud),
    writeSync: async (patch: Record<string, unknown>) => {
        writes.push(patch);
        cloud = { ...cloud, ...structuredClone(patch) };
        return structuredClone(cloud);
    },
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
    localStorage.clear();
    writes.length = 0;
    cloud = { appUserId: 'u1', library: {} };
    await seed();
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
});
