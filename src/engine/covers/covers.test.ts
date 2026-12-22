import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as idb from '@/engine/storage/idb';
import type { Track } from '@/engine/types';
import {
    albumCoverTarget,
    albumCoverUrl,
    coverUrl,
    CoverSaveError,
    customTrackCover,
    podcastCoverTarget,
    resetCustomCover,
    setCustomCover,
    trackCoverTarget,
    trackCoverUrl,
} from '.';
import { squareCrop } from './image';

vi.mock('./image', async (original) => ({
    ...(await original<typeof import('./image')>()),
    prepareCover: async (blob: Blob) => blob,
}));

const song = (id: string, album: string, cover: string | null, source: Track['source'] = { type: 'catalog' }) =>
    ({ id, title: id, album: { id: album, title: album, cover }, source }) as Track;

const image = () => new Blob(['x'], { type: 'image/png' });

let n = 0;
let made = 0;
beforeEach(() => {
    n += 1;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:cover-${++made}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
});

describe('custom covers', () => {
    test('a track inherits its album cover until it has its own', async () => {
        const album = { id: `a${n}`, cover: `c${n}` };
        const track = song(`t${n}`, album.id, album.cover);
        const original = trackCoverUrl(track, 320);

        await setCustomCover(albumCoverTarget(album), image());
        const inherited = trackCoverUrl(track, 320);
        expect(inherited).toBe(albumCoverUrl(album, 320));
        expect(inherited).toMatch(/^blob:/);
        expect(coverUrl(album.cover, 80)).toBe(inherited);

        await setCustomCover(trackCoverTarget(track), image());
        expect(trackCoverUrl(track, 320)).not.toBe(inherited);
        expect(albumCoverUrl(album, 320)).toBe(inherited);

        await resetCustomCover(trackCoverTarget(track));
        expect(trackCoverUrl(track, 320)).toBe(inherited);
        await resetCustomCover(albumCoverTarget(album));
        expect(trackCoverUrl(track, 320)).toBe(original);
    });

    test('a track override does not leak to the rest of the album', async () => {
        const first = song(`x${n}`, `a${n}`, `c${n}`);
        await setCustomCover(trackCoverTarget(first), image());
        expect(customTrackCover(song(`y${n}`, `a${n}`, `c${n}`))).toBeUndefined();
    });

    test('episodes inherit the podcast cover even with their own artwork', async () => {
        await setCustomCover(podcastCoverTarget({ id: `p${n}`, image: `i${n}` }), image());
        const source = { type: 'podcast', feedId: `p${n}` } as unknown as Track['source'];
        expect(customTrackCover(song(`e${n}`, `p${n}`, 'episode-art', source))).toBeDefined();
    });

    test('is stored on the device and reports a full disk without changing the cover', async () => {
        const album = { id: `a${n}`, cover: `c${n}` };
        await setCustomCover(albumCoverTarget(album), image());
        expect(await idb.getOne('settings', `custom_cover:album:a${n}`)).toMatchObject({ cover: `c${n}` });

        const before = albumCoverUrl(album, 320);
        vi.spyOn(idb, 'transact').mockRejectedValueOnce(new DOMException('full', 'QuotaExceededError'));
        const failure = await setCustomCover(albumCoverTarget(album), image()).catch((error: unknown) => error);
        expect(failure).toBeInstanceOf(CoverSaveError);
        expect(failure).toMatchObject({ reason: 'full' });
        expect(albumCoverUrl(album, 320)).toBe(before);
    });

    test('crops to a centred square and never upscales', () => {
        expect(squareCrop(4000, 3000)).toEqual({ x: 500, y: 0, side: 3000, size: 1280 });
        expect(squareCrop(300, 500)).toEqual({ x: 0, y: 100, side: 300, size: 300 });
    });
});
