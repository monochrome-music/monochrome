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
    sourceLockSettings: { get: vi.fn(() => '') },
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

const { resolveTrackStreamMock, directStreamMock } = vi.hoisted(() => ({
    resolveTrackStreamMock: vi.fn(),
    directStreamMock: vi.fn(),
}));

vi.mock(import('../tracks-api.js'), () => ({
    TRACKS_API_BASE_URL: 'https://api.test',
    isSourceId: (id) => /^(?:newapi|fallback2?|x):[\w-]+$/.test(String(id || '')),
    tracksStreamerAPI: {
        resolveTrackStream: resolveTrackStreamMock,
        getStreamUrl: directStreamMock,
    },
}));

vi.mock(import('../source-picker.js'), async (importOriginal) => ({
    ...(await importOriginal()),
    catalogId: (id) => String(id ?? ''),
    resolveCatalogId: async (id) => String(id ?? ''),
}));

const { LosslessAPI } = await import('../api.js');

const ID = '158277974031556608';

describe('LosslessAPI stream resolution (backend /listen)', () => {
    let api;

    beforeEach(() => {
        resolveTrackStreamMock.mockReset();
        directStreamMock.mockReset();
        api = new LosslessAPI(
            { getInstances: vi.fn(async () => []) },
            {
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

    test('streams directly through the backend /listen endpoint', async () => {
        const result = await api.getStreamUrl(ID, 'LOSSLESS');

        expect(result.sourceUrl).toBe(`https://apiv2.monochrome.st/listen/${ID}?q=lossless`);
        expect(result.listenId).toBe(ID);
    });

    test('retries bump the attempt counter', async () => {
        const retry = await api.getStreamUrl(ID, 'HIGH', { attempt: 2 });

        expect(retry.sourceUrl).toBe(`https://apiv2.monochrome.st/listen/${ID}?q=high&n=2`);
        expect(retry.attempt).toBe(2);
    });

    test('opaque x: ids pass through', async () => {
        const result = await api.getStreamUrl('x:abc_DEF-123', 'LOSSLESS', { track: { id: 'x:abc_DEF-123' } });

        expect(result.sourceUrl).toBe('https://apiv2.monochrome.st/listen/x%3Aabc_DEF-123?q=lossless');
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
