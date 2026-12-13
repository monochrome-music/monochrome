import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Track } from '../types';
import { fetchListen, listenDescriptor, prepareListen } from './listen';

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
    localStorage.clear();
});

describe('listenDescriptor', () => {
    test('builds the backend listen URL', () => {
        expect(listenDescriptor('158277974031556608', 'LOSSLESS').sourceUrl).toBe(
            'https://apiv2.monochrome.st/listen/158277974031556608?q=lossless'
        );
    });

    test('adds the attempt number and quality', () => {
        const descriptor = listenDescriptor('158277974031556608', 'HIGH', { attempt: 2 });
        expect(descriptor.sourceUrl).toBe('https://apiv2.monochrome.st/listen/158277974031556608?q=high&n=2');
        expect(descriptor.attempt).toBe(2);
        expect(descriptor.quality).toBe('HIGH');
    });

    test('names the source that failed', () => {
        expect(listenDescriptor('158277974031556608', 'LOSSLESS', { attempt: 1, failed: 'newapi' }).sourceUrl).toBe(
            'https://apiv2.monochrome.st/listen/158277974031556608?q=lossless&n=1&failed=newapi'
        );
        expect(listenDescriptor('158277974031556608', 'LOSSLESS', { failed: 'fallback2' }).sourceUrl).toBe(
            'https://apiv2.monochrome.st/listen/158277974031556608?q=lossless&failed=fallback2'
        );
    });

    test('encodes prefixed ids', () => {
        expect(listenDescriptor('x:abc_DEF-123', 'LOSSLESS').sourceUrl).toBe(
            'https://apiv2.monochrome.st/listen/x%3Aabc_DEF-123?q=lossless'
        );
    });
});

describe('prepareListen', () => {
    test('refuses tracks from a blocked label without touching the network', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');
        await expect(prepareListen(track(), 'LOSSLESS')).rejects.toMatchObject({ code: 'CONTENT_BLOCKED' });
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});

describe('fetchListen', () => {
    const ID = '158277974031556608';

    test('retries once after a 401 without waiting', async () => {
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockResolvedValueOnce(new Response(null, { status: 401 }))
            .mockResolvedValueOnce(new Response('ok', { headers: { 'X-Source': 'a' } }));
        const result = await fetchListen(ID, 'LOSSLESS');
        expect(fetchSpy).toHaveBeenCalledTimes(2);
        expect(result.descriptor.attempt).toBe(0);
        expect(result.source).toBe('a');
    });

    test('backs off between failed attempts', async () => {
        vi.useFakeTimers();
        try {
            const fetchSpy = vi
                .spyOn(globalThis, 'fetch')
                .mockResolvedValueOnce(new Response(null, { status: 502 }))
                .mockResolvedValueOnce(new Response('ok'));
            const pending = fetchListen(ID, 'LOSSLESS');
            await vi.advanceTimersByTimeAsync(700);
            expect(fetchSpy).toHaveBeenCalledTimes(1);
            await vi.advanceTimersByTimeAsync(100);
            expect((await pending).descriptor.attempt).toBe(1);
        } finally {
            vi.useRealTimers();
        }
    });

    test('times out a request that never sends headers and tries the next source', async () => {
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockImplementationOnce(
                (_input, init) =>
                    new Promise((_resolve, reject) =>
                        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
                    )
            )
            .mockResolvedValueOnce(new Response('ok'));
        const result = await fetchListen(ID, 'LOSSLESS', { timeoutMs: 20 });
        expect(fetchSpy).toHaveBeenCalledTimes(2);
        expect(result.descriptor.attempt).toBe(1);
    });
});
