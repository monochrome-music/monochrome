import { afterEach, describe, expect, test, vi } from 'vitest';
import { requestPlay, resolveListenId } from '@/engine/api/listen';
import { setSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import { decodeTrack } from '@/engine/storage/wire';
import { SilenceTracker } from './silence';
import { extractPeaks, loadWaveform } from './waveform';

vi.mock('@/engine/api/listen', () => ({
    resolveListenId: vi.fn(async (track) => track.id),
    requestPlay: vi.fn(async () => ({ url: 'https://example.test/audio' })),
}));

describe('waveform requests', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.clearAllMocks();
        localStorage.clear();
    });

    test('shares a download until the last listener leaves and allows a retry', async () => {
        const track = decodeTrack({ id: 'shared' });
        const first = new AbortController();
        const second = new AbortController();
        const fetchMock = vi
            .fn<typeof fetch>()
            .mockImplementation(
                (_url, init) =>
                    new Promise((_, reject) =>
                        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
                    )
            );
        vi.stubGlobal('fetch', fetchMock);
        const one = loadWaveform(track, first.signal);
        const two = loadWaveform(track, second.signal);
        await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        const signal = fetchMock.mock.calls[0]?.[1]?.signal;
        expect(resolveListenId).toHaveBeenCalledWith(track, { signal });
        expect(requestPlay).toHaveBeenCalledWith(track.id, 'LOW', { signal });
        first.abort();
        expect(await one).toBeNull();
        expect(signal?.aborted).toBe(false);
        second.abort();
        expect(await two).toBeNull();
        expect(signal?.aborted).toBe(true);

        fetchMock.mockResolvedValueOnce(new Response('sample'));
        vi.stubGlobal(
            'OfflineAudioContext',
            class {
                async decodeAudioData() {
                    return { duration: 1, getChannelData: () => Float32Array.of(1, 1, 1, 1) };
                }
            }
        );
        const peaks = await loadWaveform(track);
        expect(peaks).toEqual(Float32Array.of(1, 1, 1, 1));
        expect(await loadWaveform(track)).toBe(peaks);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    test('silence detection releases skipped tracks and stops before decoding stale audio', async () => {
        setSetting(SETTINGS.waveformSeekbar, true);
        const bytes = Promise.withResolvers<ArrayBuffer>();
        const read = vi.fn(() => bytes.promise);
        const fetchMock = vi.fn().mockResolvedValue({ ok: true, arrayBuffer: read });
        const decode = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        vi.stubGlobal(
            'OfflineAudioContext',
            class {
                decodeAudioData = decode;
            }
        );
        const tracker = new SilenceTracker();
        tracker.load(decodeTrack({ id: 'old', duration: 120 }));
        await vi.waitFor(() => expect(read).toHaveBeenCalledOnce());
        tracker.load(decodeTrack({ id: 'new', duration: 120 }));
        await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2));
        expect(fetchMock.mock.calls[0]?.[1].signal.aborted).toBe(true);
        tracker.load(null);
        expect(fetchMock.mock.calls[1]?.[1].signal.aborted).toBe(true);
        bytes.resolve(new ArrayBuffer(1));
        await bytes.promise;
        expect(decode).not.toHaveBeenCalled();
    });
});

describe('extractPeaks', () => {
    test('takes four normalized peaks per second', () => {
        const channel = new Float32Array(8000 * 2);
        channel.fill(0.25, 0, 4000);
        channel.fill(-0.5, 4000, 8000);
        const peaks = extractPeaks(channel, 2);
        expect(peaks).toHaveLength(8);
        expect(Array.from(peaks.subarray(0, 4))).toEqual([0.5, 0.5, 1, 1]);
        expect(peaks[7]).toBe(0);
    });

    test('caps long tracks at a thousand peaks', () => {
        expect(extractPeaks(new Float32Array(8000 * 600), 600)).toHaveLength(1000);
    });
});
