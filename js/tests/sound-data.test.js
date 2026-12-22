import { afterEach, describe, expect, test, vi } from 'vitest';
import { SoundData } from '../soundData.js';

const createStore = (saved = null) => ({
    getSetting: vi.fn(async () => saved),
    saveSetting: vi.fn(async () => {}),
});
const isrcOf = (number) => `GBAAA${String(number).padStart(7, '0')}`;
const song = (number, overrides = {}) => ({
    id: String(number),
    title: `Song ${number}`,
    isrc: isrcOf(number),
    ...overrides,
});
const feature = (number, overrides = {}) => ({ isrc: isrcOf(number), tempo: 171.005, key: 1, mode: 0, ...overrides });
const localSong = (overrides = {}) => ({
    id: 'local-1',
    isLocal: true,
    title: 'Song',
    artist: { name: 'Band' },
    duration: 200,
    ...overrides,
});

describe('tempo and key lookup', () => {
    afterEach(() => vi.restoreAllMocks());

    test('fills in streamed songs, and asks for each song once', async () => {
        const fetchBatch = vi.fn(async () => [feature(1)]);
        const store = createStore();
        const sound = new SoundData({ store, fetchBatch });
        const first = song(1);
        await Promise.all([sound.request([first]), sound.request([song(1)])]);
        expect(first).toMatchObject({ bpm: 171, key: 'C♯m' });

        const again = song(1, { isrc: 'gb-aaa-00-00001' });
        await sound.request([again]);
        expect(again.bpm).toBe(171);
        expect(fetchBatch).toHaveBeenCalledTimes(1);
        await vi.waitFor(() => expect(store.saveSetting.mock.calls.at(-1)[1][isrcOf(1)].bpm).toBe(171));
    });

    test('never asks for more songs at once than the service accepts', async () => {
        const fetchBatch = vi.fn(async (isrcs) => isrcs.map((isrc) => ({ ...feature(1), isrc })));
        const songs = Array.from({ length: 95 }, (_, i) => song(i));
        await new SoundData({ store: createStore(), fetchBatch }).request(songs);
        expect(fetchBatch.mock.calls.map(([isrcs]) => isrcs.length)).toEqual([40, 40, 15]);
        expect(songs.every(({ bpm }) => bpm === 171)).toBe(true);
    });

    test('keeps the values of the tags', async () => {
        const sound = new SoundData({ store: createStore(), fetchBatch: async () => [feature(1)] });
        const track = song(1, { key: 'G' });
        await sound.request([track]);
        expect(track).toMatchObject({ bpm: 171, key: 'G' });
    });

    test('remembers that a song is unknown, and asks again after a month', async () => {
        const fetchBatch = vi.fn(async () => []);
        const sound = new SoundData({ store: createStore(), fetchBatch });
        await sound.request([song(1)]);
        await sound.request([song(1)]);
        expect(fetchBatch).toHaveBeenCalledTimes(1);
        expect(sound.get(song(1))).toBeNull();
        const now = Date.now();
        vi.spyOn(Date, 'now').mockReturnValue(now + 31 * 24 * 60 * 60 * 1000);
        await sound.request([song(1)]);
        expect(fetchBatch).toHaveBeenCalledTimes(2);
    });

    test('a failure ends the wait, and the next visit tries again', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const fetchBatch = vi
            .fn()
            .mockRejectedValueOnce(new Error('Offline'))
            .mockResolvedValue([feature(1)]);
        const sound = new SoundData({ store: createStore(), fetchBatch });
        const track = song(1);
        await sound.request([track]);
        expect(track.bpm).toBeUndefined();
        expect(sound.isPending(track)).toBe(false);
        await vi.waitFor(async () => {
            await sound.request([track]);
            expect(track.bpm).toBe(171);
        });
    });

    test('finds a file without an ISRC through the catalog, but only the same recording', async () => {
        const catalog = [
            { title: 'Song (Live)', artist: { name: 'Band' }, duration: 201, isrc: isrcOf(8) },
            { title: 'Song', artist: { name: 'Other' }, duration: 200, isrc: isrcOf(9) },
            { title: 'Song', artist: { name: 'Band' }, duration: 201, isrc: isrcOf(1) },
        ];
        const fetchBatch = vi.fn(async () => [feature(1)]);
        const sound = new SoundData({ store: createStore(), fetchBatch, search: async () => catalog });
        const track = localSong();
        await sound.request([track]);
        expect(fetchBatch).toHaveBeenCalledWith([isrcOf(1)]);
        expect(track.bpm).toBe(171);

        const other = localSong({ title: 'Another Song' });
        await sound.request([other]);
        expect(other.bpm).toBeUndefined();
    });

    test('leaves out podcasts, videos, and streamed songs without an ISRC', async () => {
        const fetchBatch = vi.fn(async () => []);
        const sound = new SoundData({ store: createStore(), fetchBatch });
        await sound.request([song(1, { isPodcast: true }), song(2, { type: 'video' }), song(3, { isrc: '' })]);
        expect(fetchBatch).not.toHaveBeenCalled();
    });
});
