import { describe, expect, test, vi, beforeEach } from 'vitest';

vi.mock('../utils.js', () => ({
    RATE_LIMIT_ERROR_MESSAGE: 'rate limited',
    deriveTrackQuality: vi.fn(),
    delay: vi.fn(() => Promise.resolve()),
    isTrackUnavailable: vi.fn(() => false),
    getExtensionFromBlob: vi.fn(),
    getTrackDiscNumber: vi.fn(),
    normalizeQualityToken: vi.fn((quality) => quality),
    getTrackCoverId: vi.fn(),
    getCoverBlob: vi.fn(),
}));

vi.mock('../storage.js', () => ({
    trackDateSettings: { useAlbumYear: vi.fn(() => false) },
    devModeSettings: { isEnabled: vi.fn(() => false), getUrl: vi.fn(() => '') },
}));

vi.mock('../cache.js', () => ({
    APICache: class {
        async get() {
            return null;
        }
        async set() {}
        async clearExpired() {}
    },
}));

vi.mock(import('../playback-session.js'), () => ({
    ensurePlaybackSession: vi.fn(() => Promise.resolve(null)),
    clearPlaybackSession: vi.fn(),
    withPlaybackSession: vi.fn((url) => url),
    isPlaybackSessionRejected: vi.fn(() => Promise.resolve(false)),
}));

vi.mock('../proxy-utils.js', () => ({ getProxyUrl: vi.fn((url) => url) }));
vi.mock('../ffmpeg.js', () => ({ loadFfmpeg: vi.fn(), FfmpegError: class extends Error {}, ffmpeg: vi.fn() }));
vi.mock('../download-utils.ts', () => ({ triggerDownload: vi.fn(), applyAudioPostProcessing: vi.fn() }));
vi.mock('../ffmpegFormats.ts', () => ({ isCustomFormat: vi.fn(() => false) }));
vi.mock('../progressEvents.js', () => ({ DownloadProgress: class {} }));
vi.mock('../readableStreamIterator.js', () => ({ readableStreamIterator: vi.fn() }));
vi.mock('../platform-detection.js', () => ({
    isIos: false,
    isSafari: false,
    isChrome: true,
}));
vi.mock('../container-classes.js', () => ({
    TrackAlbum: class {},
    EnrichedAlbum: class {},
    EnrichedTrack: class {},
    ReplayGain: class {},
    PlaybackInfo: class {
        constructor(value) {
            Object.assign(this, value);
        }
    },
    Track: class {},
    Album: class {},
    PreparedVideo: class {},
    PreparedTrack: class {},
}));

const { resolveTrackStreamMock, directStreamMock, pickStreamMock } = vi.hoisted(() => ({
    resolveTrackStreamMock: vi.fn(),
    directStreamMock: vi.fn(),
    pickStreamMock: vi.fn(),
}));

vi.mock(import('../tracks-api.js'), () => ({
    tracksStreamerAPI: {
        resolveTrackStream: resolveTrackStreamMock,
        getStreamUrl: directStreamMock,
    },
}));

vi.mock(import('../source-picker.js'), () => ({
    API_ROOT: 'https://search-api.monochrome.st',
    catalogId: (id) => String(id ?? ''),
    resolveCatalogId: async (id) => String(id ?? ''),
    pickStream: pickStreamMock,
    reportPlayback: vi.fn(),
}));

const { LosslessAPI } = await import('../api.js');

const ID = '158277974031556608';

describe('LosslessAPI stream resolution (backend source picker)', () => {
    let api;

    beforeEach(() => {
        resolveTrackStreamMock.mockReset();
        directStreamMock.mockReset();
        pickStreamMock.mockReset();
        api = new LosslessAPI(
            { getInstances: vi.fn(async () => []) },
            {
                sourcePicker: {
                    resolveCatalogId: vi.fn(async (id) => String(id ?? '')),
                    pickStream: pickStreamMock,
                },
                playbackSession: {
                    ensurePlaybackSession: vi.fn(() => Promise.resolve(null)),
                    withPlaybackSession: vi.fn((url) => url),
                },
                tracksStreamerAPI: {
                    resolveTrackStream: resolveTrackStreamMock,
                    getStreamUrl: directStreamMock,
                },
            }
        );
        vi.spyOn(api, 'getTrackMetadata').mockResolvedValue({ id: ID, isrc: 'TESTISRC123' });
    });

    test('returns the stream the backend picked', async () => {
        pickStreamMock.mockResolvedValue({
            url: `https://search-api.monochrome.st/default/track/${ID}`,
            source: 'default',
        });

        const result = await api.getStreamUrl(ID, 'LOSSLESS');

        expect(result.source).toBe('default');
        expect(pickStreamMock).toHaveBeenCalledWith(ID, 'LOSSLESS', expect.objectContaining({ exclude: [] }));
    });

    test('passes failed sources to the picker and skips the cache', async () => {
        pickStreamMock.mockResolvedValueOnce({ url: 'a', source: 'default' });
        pickStreamMock.mockResolvedValueOnce({ url: 'b', source: 'pooh' });

        await api.getStreamUrl(ID, 'LOSSLESS');
        const retry = await api.getStreamUrl(ID, 'LOSSLESS', { exclude: ['default'] });

        expect(retry.source).toBe('pooh');
        expect(pickStreamMock).toHaveBeenLastCalledWith(
            ID,
            'LOSSLESS',
            expect.objectContaining({ exclude: ['default'] })
        );
    });

    test('plays the default source directly when the picker is unreachable', async () => {
        pickStreamMock.mockRejectedValue(new Error('network'));
        directStreamMock.mockReturnValue({ url: `https://tracks.monochrome.st/track/${ID}` });

        const result = await api.getStreamUrl(ID, 'LOSSLESS');

        expect(result.url).toBe(`https://tracks.monochrome.st/track/${ID}`);
        expect(result.source).toBe('default');
    });

    test('rejects with NO_SOURCE when no source has the track', async () => {
        pickStreamMock.mockResolvedValue(null);

        await expect(api.getStreamUrl(ID, 'LOSSLESS')).rejects.toMatchObject({ code: 'NO_SOURCE' });
    });

    test('caches picked streams per track and quality', async () => {
        pickStreamMock.mockResolvedValue({ url: 'a', source: 'default' });

        await api.getStreamUrl(ID, 'LOSSLESS');
        await api.getStreamUrl(ID, 'LOSSLESS');

        expect(pickStreamMock).toHaveBeenCalledTimes(1);
    });
});

describe('LosslessAPI missing records', () => {
    test('asks each server once when none of them has the record', async () => {
        const fetchMock = vi
            .spyOn(globalThis, 'fetch')
            .mockImplementation(async () => new Response('', { status: 404 }));
        const refreshInstances = vi.fn();
        const api = new LosslessAPI(
            { getInstances: vi.fn(async () => ['https://one.test', 'https://two.test']), refreshInstances },
            {}
        );

        await expect(api.fetchWithRetry('/album/?id=1')).rejects.toMatchObject({ status: 404 });

        expect(fetchMock.mock.calls.map(([url]) => new URL(url).hostname).sort()).toEqual(['one.test', 'two.test']);
        expect(refreshInstances).not.toHaveBeenCalled();
        fetchMock.mockRestore();
    });

    test('uses the server that has the record when another does not', async () => {
        const fetchMock = vi
            .spyOn(globalThis, 'fetch')
            .mockImplementation(async (url) => new Response('ok', { status: url.includes('two.test') ? 200 : 404 }));
        const api = new LosslessAPI({ getInstances: vi.fn(async () => ['https://one.test', 'https://two.test']) }, {});

        const response = await api.fetchWithRetry('/album/?id=1');

        expect(response.ok).toBe(true);
        fetchMock.mockRestore();
    });
});
