import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const BASE = 'http://127.0.0.1:4000/key/';
const invoke = vi.fn(async (cmd: string): Promise<unknown> => (cmd === 'media_base' ? BASE : 7));

const load = async (linux: boolean) => {
    vi.resetModules();
    vi.doMock('./platform', () => ({ isWebKitGtk: linux }));
    vi.stubGlobal('window', { __TAURI_INTERNALS__: { invoke } });
    return import('./media-url');
};

beforeEach(() => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(''))
    );
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.doUnmock('./platform');
    invoke.mockClear();
});

test('serves audio from the local server on Linux desktop', async () => {
    const media = await load(true);
    expect(await media.savedMediaUrl('a.flac')).toBe(`${BASE}file/a.flac`);
    const url = await media.createMediaUrl(new Blob(['abc']));
    expect(url).toBe(`${BASE}held/7`);
    expect(media.isDeviceMediaUrl(url)).toBe(true);
    media.releaseMediaUrl(url);
    expect(invoke).toHaveBeenLastCalledWith('media_drop', { id: 7 });
});

test('uses blob urls elsewhere', async () => {
    const media = await load(false);
    expect(await media.savedMediaUrl('a.flac')).toBeNull();
    expect(await media.createMediaUrl(new Blob(['abc']))).toBe('blob:x');
    expect(invoke).not.toHaveBeenCalled();
    media.releaseMediaUrl('blob:x');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
});

test('falls back to blob urls when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('refused')));
    const media = await load(true);
    expect(await media.hasMediaServer()).toBe(false);
    expect(await media.createMediaUrl(new Blob(['abc']))).toBe('blob:x');
});
