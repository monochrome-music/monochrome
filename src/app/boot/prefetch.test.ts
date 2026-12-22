import { beforeEach, expect, it, vi } from 'vitest';

const { getAlbum, getArtist } = vi.hoisted(() => ({
    getAlbum: vi.fn(() => Promise.resolve({})),
    getArtist: vi.fn(() => Promise.resolve({})),
}));
vi.mock('@/engine/api/catalog', () => ({ getAlbum, getArtist }));

import { prefetchPath } from './prefetch';

beforeEach(() => {
    getAlbum.mockClear();
    getArtist.mockClear();
});

it('loads album and artist pages once', () => {
    prefetchPath('/album/123');
    prefetchPath('/album/123');
    prefetchPath('/artist/x:a-B_9');
    expect(getAlbum).toHaveBeenCalledExactlyOnceWith('123');
    expect(getArtist).toHaveBeenCalledExactlyOnceWith('x:a-B_9');
});

it('ignores other pages', () => {
    prefetchPath('/artist/9/similar');
    prefetchPath('/playlist/4');
    prefetchPath('https://example.com/album/1');
    expect(getAlbum).not.toHaveBeenCalled();
    expect(getArtist).not.toHaveBeenCalled();
});
