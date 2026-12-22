import { afterEach, expect, test, vi } from 'vitest';
import { imageUrl } from '@/engine/api/images';
import { keepOfflineCovers, offlineCoverUrl, restoreOfflineCovers, saveOfflineCover } from './covers';
import { fileUrl, readFile, writeFile } from './files';

vi.mock('./files', () => ({
    fileUrl: vi.fn(async () => null),
    readFile: vi.fn(),
    writeFile: vi.fn(),
}));

afterEach(() => {
    keepOfflineCovers(new Set());
    vi.resetAllMocks();
    vi.unstubAllGlobals();
});

test('reads each distinct cover once with limited concurrency and tolerates missing files', async () => {
    let active = 0;
    let peak = 0;
    vi.mocked(readFile).mockImplementation(async (name) => {
        active++;
        peak = Math.max(active, peak);
        await Promise.resolve();
        active--;
        if (name === '0.img') throw new Error('missing');
        return new File(['art'], name);
    });
    const entries = Array.from({ length: 1000 }, (_, i) => ({ cover: String(i % 20), coverFile: `${i % 20}.img` }));
    await restoreOfflineCovers(entries);
    expect(readFile).toHaveBeenCalledTimes(20);
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(6);
    expect(offlineCoverUrl('0')).toBeUndefined();
    expect(offlineCoverUrl('19')).toMatch(/^blob:/);
});

test('uses native file URLs directly for offline artwork, including direct image links', async () => {
    const cover = 'https://example.test/art.jpg';
    vi.mocked(fileUrl).mockResolvedValue('asset://local/art.img');
    await restoreOfflineCovers([{ cover, coverFile: 'art.img' }]);
    expect(readFile).not.toHaveBeenCalled();
    expect(imageUrl(cover)).toBe('asset://local/art.img');
});

test('concurrent saves share one download and write, and a failed fetch can be retried', async () => {
    const cover = 'https://example.test/album.jpg';
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(new Response('art'));
    vi.stubGlobal('fetch', fetchMock);
    expect(await saveOfflineCover(cover, cover)).toEqual({});
    const results = await Promise.all(Array.from({ length: 20 }, () => saveOfflineCover(cover, cover)));
    expect(results.every((result) => result.cover === cover)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(writeFile).toHaveBeenCalledOnce();
    expect(imageUrl(cover)).toMatch(/^blob:/);
});
