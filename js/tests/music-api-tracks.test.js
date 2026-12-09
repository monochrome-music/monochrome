import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock(import('../api.js'), () => {
    return {
        LosslessAPI: class {
            searchTracks = vi.fn().mockResolvedValue({ items: [] });
            searchVideos = vi.fn().mockResolvedValue({ items: [] });
            searchArtists = vi.fn().mockResolvedValue({ items: [] });
            searchAlbums = vi.fn().mockResolvedValue({ items: [] });
            searchPlaylists = vi.fn().mockResolvedValue({ items: [] });
            getStreamUrl = vi.fn().mockResolvedValue({ url: 'https://tidal.com/stream' });
            getAlbum = vi.fn().mockResolvedValue({ album: {}, tracks: [] });
            getArtist = vi.fn().mockResolvedValue({ name: 'Artist' });
            clearCache = vi.fn().mockResolvedValue();
        },
    };
});

// Provide localStorage polyfill for node test environment
if (typeof globalThis.localStorage === 'undefined') {
    const store = new Map();
    globalThis.localStorage = {
        getItem: (k) => store.get(k) || null,
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: (k) => store.delete(k),
        clear: () => store.clear(),
    };
}

vi.mock(import('../playback-session.js'), () => ({
    ensurePlaybackSession: vi.fn(() => Promise.resolve(null)),
    clearPlaybackSession: vi.fn(),
    withPlaybackSession: vi.fn((url) => url),
    isPlaybackSessionRejected: vi.fn(() => Promise.resolve(false)),
}));

const { pickStreamMock } = vi.hoisted(() => ({ pickStreamMock: vi.fn() }));
vi.mock(import('../source-picker.js'), () => ({
    API_ROOT: 'https://search-api.monochrome.st',
    catalogId: (id) => String(id ?? ''),
    resolveCatalogId: async (id) => String(id ?? ''),
    pickStream: pickStreamMock,
    reportPlayback: vi.fn(),
}));

import { MusicAPI } from '../music-api.js';

describe('MusicAPI primary search and streaming integration', () => {
    let api;

    beforeEach(() => {
        pickStreamMock.mockReset();
        // Create fresh instance with injected test doubles to isolate from network/Turnstile
        api = new MusicAPI(
            {
                apiBaseUrl: 'https://api.tidal.com',
                apiToken: 'mock-token',
                getInstances: vi.fn(async () => []),
            },
            {
                sourcePicker: {
                    resolveCatalogId: vi.fn(async (id) => String(id ?? '')),
                    pickStream: pickStreamMock,
                },
                playbackSession: {
                    ensurePlaybackSession: vi.fn(() => Promise.resolve(null)),
                    withPlaybackSession: vi.fn((url) => url),
                },
            }
        );
    });

    it('uses tracksStreamerAPI as primary search', async () => {
        const mockTracksResult = {
            tracks: {
                items: [
                    {
                        id: 'tracks:track:101',
                        trackId: '101',
                        tracksTrackId: '101',
                        title: 'Song From Tracks Streamer',
                        artist: { name: 'Artist A' },
                        album: { releaseId: '201' },
                    },
                ],
                totalNumberOfItems: 1,
            },
            albums: { items: [], totalNumberOfItems: 0 },
            artists: { items: [], totalNumberOfItems: 0 },
            playlists: { items: [], totalNumberOfItems: 0 },
            videos: { items: [], totalNumberOfItems: 0 },
        };

        const searchSpy = vi.spyOn(api.tracksStreamerAPI, 'search').mockResolvedValueOnce(mockTracksResult);

        const results = await api.search('Song From Tracks Streamer');

        expect(searchSpy).toHaveBeenCalledWith('Song From Tracks Streamer', {});
        expect(results.tracks.items[0].title).toBe('Song From Tracks Streamer');
    });

    it('falls back to the catalog search when tracksStreamerAPI search fails', async () => {
        vi.spyOn(api.tracksStreamerAPI, 'search').mockRejectedValueOnce(new Error('Network error'));
        const catalogSpy = vi
            .spyOn(api.catalogAPI, 'searchTracks')
            .mockResolvedValueOnce({ items: [{ id: '1', title: 'Catalog Song' }] });
        for (const m of ['searchArtists', 'searchAlbums'])
            vi.spyOn(api.catalogAPI, m).mockResolvedValueOnce({ items: [] });
        if (api.catalogAPI.searchVideos) vi.spyOn(api.catalogAPI, 'searchVideos').mockResolvedValueOnce({ items: [] });
        if (api.catalogAPI.searchPlaylists)
            vi.spyOn(api.catalogAPI, 'searchPlaylists').mockResolvedValueOnce({ items: [] });

        const results = await api.search('Catalog Song');

        expect(catalogSpy).toHaveBeenCalled();
        expect(results.tracks.items[0].title).toBe('Catalog Song');
    });

    it('streams whatever source the backend picks', async () => {
        pickStreamMock.mockResolvedValueOnce({ url: 'https://search-api.monochrome.st/stream/pooh:1', source: 'pooh' });
        const catalogStreamSpy = vi.spyOn(api.catalogAPI, 'getStreamUrl');

        const streamInfo = await api.getStreamUrl('158277974031556608', 'LOSSLESS', {
            track: { title: 'Some Song', artist: { name: 'Some Artist' } },
        });

        expect(pickStreamMock).toHaveBeenCalledWith('158277974031556608', 'LOSSLESS', expect.any(Object));
        expect(catalogStreamSpy).not.toHaveBeenCalled();
        expect(streamInfo.source).toBe('pooh');
    });

    it('fetches albums via tracksStreamerAPI when id has tracks prefix or provider', async () => {
        const mockAlbum = {
            album: {
                id: 'tracks:album:155142458219433984',
                releaseId: '155142458219433984',
                title: 'RAM',
            },
            tracks: [],
        };

        const getAlbumSpy = vi.spyOn(api.tracksStreamerAPI, 'getAlbum').mockResolvedValueOnce(mockAlbum);
        const result = await api.getAlbum('155142458219433984', 'tracks');

        expect(getAlbumSpy).toHaveBeenCalledWith('155142458219433984');
        expect(result.album.title).toBe('RAM');
    });

    it('fetches artists via tracksStreamerAPI when id has tracks provider', async () => {
        const mockArtist = {
            id: 'tracks:artist:153542153123926016',
            artistId: '153542153123926016',
            name: 'Daft Punk',
            tracks: [{ id: '1', title: 'One More Time' }],
        };

        const getArtistSpy = vi.spyOn(api.tracksStreamerAPI, 'getArtist').mockResolvedValueOnce(mockArtist);
        const result = await api.getArtist('153542153123926016', 'tracks');

        expect(getArtistSpy).toHaveBeenCalledWith('153542153123926016');
        expect(result.name).toBe('Daft Punk');
    });

    it('refuses to stream tracks from a blocked label', async () => {
        const blockedTrack = {
            id: '161881457080889344',
            trackId: '161881457080889344',
            tracksTrackId: '161881457080889344',
            provider: 'tracks',
            title: 'Niciun Glonț Nu Doare Cât Dragostea',
            label: 'KHK',
            copyright: '2021 KHK distributed by Global Records',
            album: { label: 'KHK', copyright: '2021 KHK distributed by Global Records' },
        };
        const resolveSpy = vi.spyOn(api.tracksStreamerAPI, 'resolveTrackStream');
        resolveSpy.mockClear();

        await expect(api.getStreamUrl('161881457080889344', 'LOSSLESS', { track: blockedTrack })).rejects.toMatchObject(
            { code: 'CONTENT_BLOCKED' }
        );
        expect(resolveSpy).not.toHaveBeenCalled();
    });

    it('streams tracks from allowed labels', async () => {
        const allowedTrack = {
            id: '158277974031556608',
            trackId: '158277974031556608',
            tracksTrackId: '158277974031556608',
            provider: 'tracks',
            title: 'Go Gettas',
            copyright: '2020 bedroom collective',
            album: { label: 'bedroom collective', copyright: '2020 bedroom collective' },
        };
        pickStreamMock.mockResolvedValueOnce({
            url: 'https://search-api.monochrome.st/default/track/158277974031556608',
        });

        const stream = await api.getStreamUrl('158277974031556608', 'LOSSLESS', { track: allowedTrack });

        expect(stream.url).toBe('https://search-api.monochrome.st/default/track/158277974031556608');
    });
});
