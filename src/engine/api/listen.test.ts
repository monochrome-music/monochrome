import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Track } from '../types';
import { prepareListen } from './listen';
import { NoSourceError } from './errors';
import { requestPlay } from './listen-source';
import { searchTracks } from './search';

vi.mock('./search', async (original) => ({
    ...(await original<typeof import('./search')>()),
    searchTracks: vi.fn(),
}));
vi.mock('./listen-source', async (original) => ({
    ...(await original<typeof import('./listen-source')>()),
    requestPlay: vi.fn(),
}));

const track = (overrides: Partial<Track> = {}): Track => ({
    kind: 'track',
    id: '161881457080889344',
    title: 'Niciun Glonț Nu Doare Cât Dragostea',
    version: null,
    duration: 180,
    explicit: false,
    isrc: null,
    artist: { id: '1', name: 'Artist' },
    artists: [{ id: '1', name: 'Artist' }],
    album: {
        id: '2',
        title: 'Album',
        cover: null,
        releaseDate: null,
        label: 'KHK',
        copyright: '2021 KHK distributed by Global Records',
    },
    trackNumber: 1,
    discNumber: 1,
    unavailable: false,
    audioQuality: 'LOSSLESS',
    recordingId: null,
    copyrights: [],
    source: { type: 'catalog' },
    ...overrides,
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(requestPlay).mockReset();
    vi.mocked(searchTracks).mockReset();
    localStorage.clear();
});

describe('prepareListen', () => {
    test('refuses tracks from a blocked label without touching the network', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');
        await expect(prepareListen(track(), 'LOSSLESS')).rejects.toMatchObject({ code: 'CONTENT_BLOCKED' });
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});

describe('prepareListen when a song is missing', () => {
    const album = { id: '9', title: 'Album', cover: null, releaseDate: null, label: 'Label', copyright: null };
    const song = (id: string, overrides: Partial<Track> = {}) => track({ id, title: 'Song', album, ...overrides });
    const serve = (...available: string[]) =>
        vi
            .mocked(requestPlay)
            .mockImplementation((id) =>
                available.includes(id)
                    ? Promise.resolve({ listenId: id } as never)
                    : Promise.reject(new NoSourceError())
            );
    const asked = () => vi.mocked(requestPlay).mock.calls.map(([id]) => id);

    test('plays another copy and goes straight to it next time', async () => {
        serve('x:b');
        vi.mocked(searchTracks).mockResolvedValue([song('x:live', { title: 'Song (Live)' }), song('x:a'), song('x:b')]);
        expect(await prepareListen(song('x:a'), 'LOSSLESS')).toMatchObject({ listenId: 'x:b' });
        await prepareListen(song('x:a'), 'LOSSLESS', { attempt: 1, failed: 'r1' });
        expect(asked()).toEqual(['x:a', 'x:b', 'x:b']);
        expect(vi.mocked(requestPlay).mock.calls[2]?.[2]).toMatchObject({ failed: 'r1' });
        expect(searchTracks).toHaveBeenCalledTimes(1);
    });

    test('forgets a copy that goes missing too', async () => {
        serve('x:j');
        vi.mocked(searchTracks).mockResolvedValue([song('x:j')]);
        await prepareListen(song('x:i'), 'LOSSLESS');
        serve('x:i');
        await expect(prepareListen(song('x:i'), 'LOSSLESS')).rejects.toMatchObject({ missing: true });
        expect(await prepareListen(song('x:i'), 'LOSSLESS')).toMatchObject({ listenId: 'x:i' });
    });

    test('gives up with the original error after two other copies', async () => {
        serve();
        vi.mocked(searchTracks).mockResolvedValue(['x:d', 'x:e', 'x:f'].map((id) => song(id)));
        await expect(prepareListen(song('x:c'), 'LOSSLESS')).rejects.toMatchObject({ missing: true });
        expect(asked()).toEqual(['x:c', 'x:d', 'x:e']);
    });

    test('keeps the original error when the search fails', async () => {
        serve();
        vi.mocked(searchTracks).mockRejectedValue(new Error('offline'));
        await expect(prepareListen(song('x:g'), 'LOSSLESS')).rejects.toMatchObject({ missing: true });
    });

    test('does not search when the server is busy or the song plays', async () => {
        vi.mocked(requestPlay).mockRejectedValueOnce(new NoSourceError('Play failed: 429'));
        await expect(prepareListen(song('x:h'), 'LOSSLESS')).rejects.toThrow('429');
        serve('x:h');
        await prepareListen(song('x:h'), 'LOSSLESS');
        expect(searchTracks).not.toHaveBeenCalled();
    });
});
