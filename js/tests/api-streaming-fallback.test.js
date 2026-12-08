import { describe, expect, test, vi, beforeEach } from 'vitest';

vi.mock('../utils.js', () => ({
    RATE_LIMIT_ERROR_MESSAGE: 'rate limited',
    deriveTrackQuality: vi.fn(),
    delay: vi.fn(() => Promise.resolve()),
    isTrackUnavailable: vi.fn(() => false),
    getExtensionFromBlob: vi.fn(),
    getTrackDiscNumber: vi.fn(),
    normalizeQualityToken: vi.fn((quality) => quality),
    isAtmosQuality: vi.fn((quality) => String(quality || '').startsWith('DOLBY_ATMOS_')),
    isAc4AtmosQuality: vi.fn((quality) => String(quality || '').startsWith('DOLBY_ATMOS_AC4_')),
    getTrackCoverId: vi.fn(),
    getCoverBlob: vi.fn(),
}));

vi.mock('../storage.js', () => ({
    playbackSourceSettings: { get: vi.fn(() => 'auto') },
    preferDolbyAtmosSettings: { isEnabled: vi.fn(() => false) },
    trackDateSettings: { useAlbumYear: vi.fn(() => false) },
    devModeSettings: { isEnabled: vi.fn(() => false), getUrl: vi.fn(() => '') },
    unifiedPlaybackSettings: {
        isEnabled: vi.fn(() => false),
        getApiBaseUrl: vi.fn(() => 'https://unified.example'),
        getApiToken: vi.fn(() => ''),
    },
    deezerFallbackSettings: { isEnabled: vi.fn(() => false), getApiBaseUrl: vi.fn(() => '') },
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

vi.mock('../playback-session.js', () => ({
    ensurePlaybackSession: vi.fn(() => Promise.resolve(null)),
    clearPlaybackSession: vi.fn(),
    withPlaybackSession: vi.fn((url) => url),
    isPlaybackSessionRejected: vi.fn(() => Promise.resolve(false)),
}));

vi.mock('../dash-downloader.ts', () => ({ DashDownloader: class {} }));
vi.mock('../hls-downloader.js', () => ({ HlsDownloader: class {} }));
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
    canBrowserStreamAtmosQuality: vi.fn(() => true),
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

vi.mock('../tracks-api.js', () => ({
    tracksStreamerAPI: {
        resolveTrackStream: resolveTrackStreamMock,
        getStreamUrl: directStreamMock,
    },
}));

const { LosslessAPI } = await import('../api.js');

describe('LosslessAPI stream resolution', () => {
    let api;

    beforeEach(() => {
        api = new LosslessAPI({ getInstances: vi.fn(async () => []) });
        vi.spyOn(api, 'getTrackMetadata').mockResolvedValue({ id: '158277974031556608', isrc: 'TESTISRC123' });
        resolveTrackStreamMock.mockReset();
        directStreamMock.mockReset();
    });

    test('returns the catalog stream resolved from track metadata', async () => {
        resolveTrackStreamMock.mockResolvedValue({
            url: 'https://tracks.monochrome.st/track/158277974031556608',
            provider: 'monochrome',
        });

        const result = await api.getStreamUrl('158277974031556608', 'LOSSLESS');

        expect(result.url).toBe('https://tracks.monochrome.st/track/158277974031556608');
        expect(resolveTrackStreamMock).toHaveBeenCalledWith(
            '158277974031556608',
            'LOSSLESS',
            expect.objectContaining({ track: expect.objectContaining({ id: '158277974031556608' }) })
        );
    });

    test('falls back to the direct catalog URL when metadata resolution fails', async () => {
        resolveTrackStreamMock.mockRejectedValue(new Error('not found'));
        directStreamMock.mockReturnValue({ url: 'https://tracks.monochrome.st/track/123' });

        const result = await api.getStreamUrl('123', 'LOSSLESS');

        expect(result.url).toBe('https://tracks.monochrome.st/track/123');
        expect(directStreamMock).toHaveBeenCalledWith('123', 'LOSSLESS', expect.any(Object));
    });

    test('rejects when the catalog cannot produce a stream URL', async () => {
        resolveTrackStreamMock.mockResolvedValue(null);
        directStreamMock.mockReturnValue(null);

        await expect(api.getStreamUrl('123', 'LOSSLESS')).rejects.toThrow(
            'Could not resolve stream URL for track ID: 123'
        );
    });

    test('caches resolved stream URLs per track and quality', async () => {
        resolveTrackStreamMock.mockResolvedValue({ url: 'https://tracks.monochrome.st/track/123' });

        await api.getStreamUrl('123', 'LOSSLESS');
        await api.getStreamUrl('123', 'LOSSLESS');

        expect(resolveTrackStreamMock).toHaveBeenCalledTimes(1);
    });
});
