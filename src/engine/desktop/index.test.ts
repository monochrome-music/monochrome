import { afterEach, describe, expect, it, vi } from 'vitest';

const getTrack = vi.fn();
vi.mock('@/engine/api/catalog', () => ({ getTrack }));
vi.mock('@/engine/offline/covers', () => ({
    offlineCoverUrl: (cover: string) => (cover.includes('/saved') ? 'blob:http://tauri.localhost/1' : undefined),
}));

const long = `https://covers.test/${'a'.repeat(280)}.jpg`;
const short = 'https://covers.test/a.jpg';

const play = async (track: unknown) => {
    const invoke = vi.fn(async (_cmd: string, _args?: Record<string, unknown>) => undefined);
    vi.stubGlobal('__TAURI_INTERNALS__', { invoke });
    const handlers: Record<string, () => void> = {};
    const { attachDiscordPresence } = await import('./index');
    const core = {
        track,
        active: { duration: 10, currentTime: 0, paused: false },
        events: { on: (event: string, fn: () => void) => ((handlers[event] = fn), () => undefined) },
    };
    attachDiscordPresence({ core } as never);
    handlers.trackstart?.();
    await vi.waitFor(() => expect(invoke).toHaveBeenCalled());
    return (invoke.mock.calls[0]?.[1] as { song: { artwork: string } }).song.artwork;
};

describe('Discord cover', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        getTrack.mockReset();
    });

    it('sends a short cover as it is', async () => {
        expect(await play({ id: 'x:1', title: 'A', album: { cover: short } })).toBe(short);
        expect(getTrack).not.toHaveBeenCalled();
    });

    it('sends the online cover of a song saved for offline', async () => {
        const saved = 'https://covers.test/saved.jpg';
        getTrack.mockResolvedValue({ album: { cover: saved } });
        expect(await play({ id: 'x:4', title: 'A', album: { cover: saved } })).toBe(saved);
        expect(getTrack).not.toHaveBeenCalled();
    });

    it('replaces a cover Discord would reject', async () => {
        getTrack.mockResolvedValue({ album: { cover: short } });
        expect(await play({ id: 'x:2', title: 'A', album: { cover: long } })).toBe(short);
    });

    it('still updates when the lookup fails', async () => {
        getTrack.mockRejectedValue(new Error('offline'));
        expect(await play({ id: 'x:3', title: 'A', album: { cover: long } })).toBe('');
    });
});
