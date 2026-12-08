// js/music-api.js

import { LosslessAPI } from './api.js';
import { PodcastsAPI } from './podcasts-api.js';
import { musicProviderSettings, contentBlockingSettings, playbackSourceSettings } from './storage.js';
import { resolveAltStream, resolvePoohStream } from './alt-source.js';
import {
    TRACKS_API_BASE_URL,
    TracksStreamerAPI,
    tracksStreamerAPI,
    normalizeTracksSearchResults,
    extractTracksSuggestions,
} from './tracks-api.js';
import { getCommunityPlaylist } from './community-playlists.js';
import { DeezerRecommendations } from './deezer-recs.js';

/**
 * MusicAPI - Singleton class that provides a unified interface for accessing music streaming services.
 *
 * Supports the catalog provider and includes functionality for searching,
 * retrieving metadata, streaming, and managing playlists, artists, albums, tracks, and podcasts.
 *
 * @class MusicAPI
 * @classdesc Manages API interactions with music providers and provides caching mechanisms
 * for cover artwork and video metadata.
 *
 * @example
 * // Initialize the MusicAPI
 * await MusicAPI.initialize(settings);
 *
 * // Get the singleton instance
 * const api = MusicAPI.instance;
 *
 * // Search for tracks
 * const results = await api.search('query');
 *
 * // Get a specific track
 * const track = await api.getTrack('track-id');
 *
 * // Get stream URL
 * const streamUrl = await api.getStreamUrl('track-id', 'HIGH');
 *
 * @property {LosslessAPI} catalogAPI - The catalog API instance
 * @property {PodcastsAPI} podcastsAPI - The Podcasts API instance
 * @property {Object} _settings - Configuration settings
 * @property {Map} videoArtworkCache - Cache for video artwork data
 *
 * @throws {Error} Throws if instance is accessed before initialization
 * @throws {Error} Throws if initialize is called more than once
 */
export class MusicAPI {
    static #instance = null;
    /**
     * @type {MusicAPI}
     */
    static get instance() {
        if (!MusicAPI.#instance) {
            throw new Error('MusicAPI not initialized. Call MusicAPI.initialize(settings) first.');
        }
        return MusicAPI.#instance;
    }

    /** @private */
    constructor(settings) {
        this.catalogAPI = new LosslessAPI(settings);
        this.tracksStreamerAPI = tracksStreamerAPI;
        this.deezerRecs = new DeezerRecommendations(this);
        this.podcastsAPI = new PodcastsAPI();
        this._settings = settings;
        this.videoArtworkCache = new Map();
        this.videoArtworkRequests = new Map();
        this.tracksTrackCache = new Map();
        this.tracksArtistCache = new Map();
        this.tracksAlbumCache = new Map();
        this.tracksPlaylistCache = new Map();
        this.tracksEntityRequests = new Map();
        this.tracksArtistIds = new Set();
        this.tracksAlbumIds = new Set();
        this.tracksPlaylistIds = new Set();
    }

    static async initialize(settings) {
        if (MusicAPI.#instance) {
            throw new Error('MusicAPI is already initialized');
        }

        const api = new MusicAPI(settings);
        return (MusicAPI.#instance = api);
    }

    getCurrentProvider() {
        return musicProviderSettings.getProvider();
    }

    // Get the appropriate API based on provider
    getAPI() {
        return this.catalogAPI;
    }

    async canPlayLegacyStream(trackInfo) {
        return this.getAPI().canPlayLegacyStream(trackInfo);
    }

    // Search methods
    async search(query, options = {}) {
        try {
            const tracksResults = await this.tracksStreamerAPI.search(query, options);
            if (
                tracksResults &&
                (tracksResults.tracks?.items?.length ||
                    tracksResults.albums?.items?.length ||
                    tracksResults.artists?.items?.length)
            ) {
                await Promise.all([
                    this.enrichTracksWithReleaseInfo(
                        this.applyReleaseInfoFromAlbums(tracksResults.tracks?.items, tracksResults.albums?.items),
                        options
                    ),
                    this.enrichAlbumsWithReleaseInfo(tracksResults.albums?.items, options),
                ]);
                return this.cacheTracksResults(tracksResults);
            }
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            if (import.meta.env.DEV) console.warn('[search] Tracks Streamer unavailable, trying fallbacks', error);
        }

        const api = this.getAPI();
        if (typeof api.search === 'function') return api.search(query, options);
        return this.searchWithCurrentProvider(query, options);
    }

    async searchWithCurrentProvider(query, options = {}) {
        const api = this.getAPI();
        const [tracksResult, videosResult, artistsResult, albumsResult, playlistsResult] = await Promise.all([
            api.searchTracks(query, options),
            api.searchVideos ? api.searchVideos(query, options) : Promise.resolve({ items: [] }),
            api.searchArtists(query, options),
            api.searchAlbums(query, options),
            api.searchPlaylists ? api.searchPlaylists(query, options) : Promise.resolve({ items: [] }),
        ]);

        return {
            tracks: tracksResult,
            videos: videosResult,
            artists: artistsResult,
            albums: albumsResult,
            playlists: playlistsResult,
        };
    }

    async searchTracks(query, options = {}) {
        try {
            const result = await this.tracksStreamerAPI.searchTracks(query, options);
            if (result?.items && result.items.length > 0) {
                // Matchers (recommendations) pick one result and run it through
                // filterUserContent later; don't fetch every result's release.
                if (!options.skipReleaseInfo) await this.enrichTracksWithReleaseInfo(result.items, options);
                this.cacheTracks(result.items);
                return result;
            }
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            if (import.meta.env.DEV)
                console.warn('[searchTracks] Tracks Streamer unavailable, trying fallbacks', error);
        }
        return this.searchSection('tracks', 'songs', query, options, () => this.getAPI().searchTracks(query, options));
    }

    async searchArtists(query, options = {}) {
        try {
            const result = await this.tracksStreamerAPI.searchArtists(query, options);
            if (result?.items && result.items.length > 0) {
                for (const artist of result.items) {
                    if (artist.tracksArtistId) this.tracksArtistIds.add(String(artist.tracksArtistId));
                }
                return result;
            }
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            if (import.meta.env.DEV)
                console.warn('[searchArtists] Tracks Streamer unavailable, trying fallbacks', error);
        }
        return this.searchSection('artists', 'artists', query, options, () =>
            this.getAPI().searchArtists(query, options)
        );
    }

    async searchAlbums(query, options = {}) {
        try {
            const result = await this.tracksStreamerAPI.searchAlbums(query, options);
            if (result?.items && result.items.length > 0) {
                if (!options.skipReleaseInfo) await this.enrichAlbumsWithReleaseInfo(result.items, options);
                for (const album of result.items) {
                    if (album.tracksReleaseId) this.tracksAlbumIds.add(String(album.tracksReleaseId));
                }
                return result;
            }
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            if (import.meta.env.DEV)
                console.warn('[searchAlbums] Tracks Streamer unavailable, trying fallbacks', error);
        }
        return this.searchSection('albums', 'albums', query, options, () => this.getAPI().searchAlbums(query, options));
    }

    async searchPlaylists(query, options = {}) {
        return this.searchSection('playlists', 'playlists', query, options, () =>
            this.catalogAPI.searchPlaylists(query, options)
        );
    }

    async searchVideos(query, options = {}) {
        return this.searchSection('videos', 'music-videos', query, options, () =>
            this.catalogAPI.searchVideos(query, options)
        );
    }

    async searchSuggestions(query, options = {}) {
        try {
            const results = await this.searchTracks(query, { ...options, limit: options.limit || 8 });
            const items = contentBlockingSettings.filterTracks(results?.items || []);
            const suggestions = extractTracksSuggestions(items, query);
            if (suggestions && suggestions.length > 0) return suggestions;
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            if (import.meta.env.DEV) console.warn('[searchSuggestions] Tracks Streamer unavailable', error);
        }
        return [];
    }

    async searchSection(_section, _type, _query, _options, currentSearch) {
        return currentSearch();
    }

    async searchPodcasts(query, options = {}) {
        return this.podcastsAPI.searchPodcasts(query, options);
    }

    async getPodcast(id, options = {}) {
        return this.podcastsAPI.getPodcastById(id, options);
    }

    async getPodcastEpisodes(id, options = {}) {
        return this.podcastsAPI.getPodcastEpisodes(id, options);
    }

    async getTrendingPodcasts(options = {}) {
        return this.podcastsAPI.getTrendingPodcasts(options);
    }

    // Get methods
    async getTrack(id, quality) {
        if (this.isTracksId(id, 'track') || this.isTracksId(id)) {
            const track = await this.getTrackMetadata(id);
            return { track, info: track, originalTrackUrl: track?.url || null };
        }
        const tracksTrack = this.getCachedTracksTrack(id);
        if (tracksTrack) return { track: tracksTrack, info: tracksTrack, originalTrackUrl: tracksTrack?.url || null };
        if (/^\d{17,20}$/.test(String(id))) {
            const track = await this.getTrackMetadata(id);
            return { track, info: track, originalTrackUrl: track?.url || null };
        }
        const api = this.getAPI();
        const cleanId = this.stripProviderPrefix(id);
        return api.getTrack(cleanId, quality);
    }

    async getTrackMetadata(id) {
        if (this.isTracksId(id, 'track')) {
            const cached = this.getCachedTracksTrack(id);
            if (cached) return cached;
            const tracksId = this.getTracksId(id, 'track');
            const placeholder = {
                id: tracksId,
                trackId: tracksId,
                tracksTrackId: tracksId,
                provider: 'tracks',
                type: 'track',
                title: `Track ${tracksId}`,
                duration: 0,
                playable: true,
                url: `${TRACKS_API_BASE_URL}/track/${tracksId}`,
                _href: `/track/${tracksId}`,
            };
            this.cacheTracks([placeholder]);
            return placeholder;
        }
        const tracksTrack = this.getCachedTracksTrack(id);
        if (tracksTrack) return tracksTrack;
        if (/^\d{17,20}$/.test(String(id))) {
            // Direct link to a track that has not been seen in search yet.
            const fromStream = await this.tracksStreamerAPI.getTrackInfoFromStream(id).catch(() => null);
            if (fromStream) {
                this.cacheTracks([fromStream]);
                return fromStream;
            }
        }
        const api = this.getAPI();
        const cleanId = this.stripProviderPrefix(id);
        return api.getTrackMetadata(cleanId);
    }

    async getAlbum(id, provider = null) {
        if (this.isTracksId(id, 'album', provider) || this.tracksAlbumIds.has(String(id))) {
            const tracksId = this.getTracksId(id, 'album');
            if (this.tracksAlbumCache.has(String(tracksId))) return this.tracksAlbumCache.get(String(tracksId));
            const requestKey = `tracks:album:${tracksId}`;
            if (this.tracksEntityRequests.has(requestKey)) return this.tracksEntityRequests.get(requestKey);
            const request = this.tracksStreamerAPI
                .getAlbum(tracksId)
                .then((result) => {
                    this.tracksAlbumIds.add(String(tracksId));
                    this.tracksAlbumCache.set(String(tracksId), result);
                    if (result.tracks) this.cacheTracks(result.tracks);
                    return result;
                })
                .finally(() => this.tracksEntityRequests.delete(requestKey));
            this.tracksEntityRequests.set(requestKey, request);
            return request;
        }
        const api = this.getAPI();
        const cleanId = this.stripProviderPrefix(id);
        return api.getAlbum(cleanId);
    }

    async getArtist(id, provider = null) {
        if (this.isTracksId(id, 'artist', provider) || this.tracksArtistIds.has(String(id))) {
            const tracksId = this.getTracksId(id, 'artist');
            const cached = this.tracksArtistCache.get(String(tracksId));
            if (cached) return cached;
            const requestKey = `tracks:artist:${tracksId}`;
            if (this.tracksEntityRequests.has(requestKey)) return this.tracksEntityRequests.get(requestKey);
            const request = this.tracksStreamerAPI
                .getArtist(tracksId)
                .then(async (artist) => {
                    this.tracksArtistIds.add(String(tracksId));
                    await this.enrichTracksWithReleaseInfo(artist.tracks);
                    this.tracksArtistCache.set(String(tracksId), artist);
                    if (artist.tracks) this.cacheTracks(artist.tracks);
                    for (const album of [...(artist.albums || []), ...(artist.eps || [])]) {
                        if (album.tracksReleaseId) this.tracksAlbumIds.add(String(album.tracksReleaseId));
                    }
                    return artist;
                })
                .finally(() => this.tracksEntityRequests.delete(requestKey));
            this.tracksEntityRequests.set(requestKey, request);
            return request;
        }
        const api = this.getAPI();
        const cleanId = this.stripProviderPrefix(id);
        return api.getArtist(cleanId);
    }

    async getArtistBiography(id) {
        if (this.isTracksId(id, 'artist') || this.tracksArtistIds.has(String(id))) {
            const artist = this.tracksArtistCache.get(String(this.getTracksId(id, 'artist')));
            return artist?.biography || null;
        }
        const api = this.getAPI();
        const cleanId = this.stripProviderPrefix(id);
        if (typeof api.getArtistBiography === 'function') {
            return api.getArtistBiography(cleanId);
        }
        return null;
    }

    async getVideo(id) {
        const api = this.getAPI();
        const cleanId = this.stripProviderPrefix(id);
        return api.getVideo(cleanId);
    }

    async getVideoStreamUrl(id) {
        const api = this.getAPI();
        const cleanId = this.stripProviderPrefix(id);
        if (typeof api.getVideoStreamUrl === 'function') {
            return api.getVideoStreamUrl(cleanId);
        }
    }

    async getArtistSocials(artistName) {
        return this.catalogAPI.getArtistSocials(artistName);
    }

    async getPlaylist(id, _provider = null) {
        if (id?.startsWith('VL')) {
            return getCommunityPlaylist(id);
        }

        return this.catalogAPI.getPlaylist(id);
    }

    async getMix(id) {
        return this.catalogAPI.getMix(id);
    }

    async getTrackRecommendations(id) {
        const api = this.getAPI();
        const cleanId = this.stripProviderPrefix(id);
        if (typeof api.getTrackRecommendations === 'function') {
            return api.getTrackRecommendations(cleanId);
        }
        return [];
    }

    // Stream methods
    async getStreamUrl(id, quality, options = {}) {
        let track = options?.track || this.getCachedTracksTrack(id);

        if (!track && (this.isTracksId(id) || /^\d{17,20}$/.test(String(id)))) {
            track = await this.getTrackMetadata(id).catch(() => null);
        }

        const isTracksCatalogTrack = track && (track.provider === 'tracks' || track.tracksTrackId || track.recordingId);
        if (
            isTracksCatalogTrack &&
            !track.label &&
            !track.copyright &&
            !track.album?.label &&
            !track.album?.copyright
        ) {
            await this.enrichTracksWithReleaseInfo([track], options);
        }

        if (track && contentBlockingSettings.shouldHideTrack(track)) {
            const error = new Error('This content is unavailable.');
            error.code = 'CONTENT_BLOCKED';
            throw error;
        }

        // pooh/senl (chosen in settings or the player-bar menu, or forced by failover).
        const source = options?.source || playbackSourceSettings.get();
        if (source === 'backup' || source === 'pooh') {
            return this.catalogAPI.getStreamUrl(id, quality, { ...options, track, source });
        }

        try {
            const stream = await this.tracksStreamerAPI.resolveTrackStream(id, quality, {
                ...options,
                track,
            });
            if (stream?.url) return stream;
            const fallback = this.tracksStreamerAPI.getStreamUrl(this.getTracksId(id), quality, { track });
            if (fallback?.url) return fallback;
        } catch (error) {
            if (source !== 'auto') throw error;
        }
        if (source === 'auto') {
            const poohResult = await resolvePoohStream(track, quality).catch(() => null);
            if (poohResult?.url) return poohResult;
            const altResult = await resolveAltStream(track, quality).catch(() => null);
            if (altResult?.url) return altResult;
        }
        throw new Error(`Could not resolve stream URL for track ID: ${id}`);
    }

    usesSingleUsePlaybackUrls() {
        return this.getAPI().usesSingleUsePlaybackUrls?.() === true;
    }

    clearMonochromePlaybackSession() {
        this.getAPI().clearMonochromePlaybackSession?.();
    }

    // Cover/artwork methods
    getCoverUrl(id, size = '320') {
        if (!id) {
            return '/images/monochrome_logo.svg';
        }
        if (typeof id === 'string' && /^(?:https?:|blob:|data:|assets\/)/.test(id)) {
            return id;
        }
        return this.catalogAPI.getCoverUrl(this.stripProviderPrefix(id), size);
    }

    getCoverSrcset(id) {
        if (typeof id === 'string' && id.startsWith('blob:')) {
            return '';
        }
        return this.catalogAPI.getCoverSrcset(this.stripProviderPrefix(id));
    }

    getVideoCoverUrl(imageId, size = '1280') {
        if (!imageId) {
            return null;
        }
        if (typeof imageId === 'string' && imageId.startsWith('blob:')) {
            return imageId;
        }
        return this.catalogAPI.getVideoCoverUrl(this.stripProviderPrefix(imageId), size);
    }

    async getVideoArtwork() {
        // Animated covers came from Apple Music, which is no longer used.
        return null;
    }

    getArtistPictureUrl(id, size = '320') {
        if (!id) {
            return '/images/monochrome_logo.svg';
        }
        if (typeof id === 'string' && /^(?:https?:|blob:|data:|assets\/)/.test(id)) return id;
        return this.catalogAPI.getArtistPictureUrl(this.stripProviderPrefix(id), size);
    }

    getArtistPictureSrcset(id) {
        return this.catalogAPI.getArtistPictureSrcset(this.stripProviderPrefix(id));
    }

    async getArtistBanner(artistName) {
        const cacheKey = `banner-${artistName}`.toLowerCase();
        if (this.videoArtworkCache.has(cacheKey)) {
            return this.videoArtworkCache.get(cacheKey);
        }

        try {
            const url = `https://artwork-boidu-dev.samidy.workers.dev/artist?a=${encodeURIComponent(artistName)}`;
            const response = await fetch(url);
            if (!response.ok) return null;
            const data = await response.json();

            let hlsUrl = null;
            if (data.animated) {
                if (typeof data.animated === 'string') {
                    hlsUrl = data.animated;
                } else if (typeof data.animated === 'object') {
                    hlsUrl = data.animated.hls || data.animated.url || data.animated.hlsUrl || data.animated.videoUrl;

                    if (!hlsUrl) {
                        for (const key in data.animated) {
                            if (typeof data.animated[key] === 'string' && data.animated[key].includes('.m3u8')) {
                                hlsUrl = data.animated[key];
                                break;
                            }
                        }
                    }
                }
            }

            const result = {
                hlsUrl: hlsUrl,
            };
            this.videoArtworkCache.set(cacheKey, result);
            return result;
        } catch (error) {
            console.warn('Failed to fetch artist banner:', error);
            return null;
        }
    }

    extractStreamUrlFromManifest(manifest) {
        return this.catalogAPI.extractStreamUrlFromManifest(manifest);
    }

    // Helper methods
    stripProviderPrefix(id) {
        if (typeof id === 'string') {
            if (id.startsWith('q:') || id.startsWith('t:')) {
                return id.slice(2);
            }
        }
        return id;
    }

    isTracksId(id, type = null, provider = null) {
        if (provider === 'tracks' || provider === 'monochrome') return true;
        if (typeof id !== 'string') return false;
        if (id.startsWith(type ? `tracks:${type}:` : 'tracks:')) return true;
        if (id.startsWith('mono:')) return true;
        if (/^\d{17,20}$/.test(id)) {
            // The catalog is the only provider now, so snowflake album/artist
            // IDs resolve directly. Track metadata has no catalog endpoint, so
            // only treat cached track IDs as resolvable.
            if (type === 'track') return this.tracksTrackCache.has(id);
            return true;
        }
        return false;
    }

    getTracksId(id, type = null) {
        if (typeof id !== 'string') return String(id || '');
        const prefix = type ? `tracks:${type}:` : 'tracks:';
        if (id.startsWith(prefix)) return id.slice(prefix.length);
        if (id.startsWith('tracks:')) return id.replace(/^tracks:[^:]+:/, '');
        if (id.startsWith('mono:')) return id.replace(/^mono:[^:]+:/, '');
        return id;
    }

    cacheTracks(tracks = []) {
        for (const track of tracks) {
            if (!track) continue;
            const tid = String(track.tracksTrackId || track.trackId || track.id || '');
            this.tracksTrackCache.set(String(track.id), track);
            if (tid) this.tracksTrackCache.set(tid, track);
            if (track.album?.tracksReleaseId) {
                this.tracksAlbumIds.add(String(track.album.tracksReleaseId));
            }
            if (track.album?.releaseId) {
                this.tracksAlbumIds.add(String(track.album.releaseId));
            }
            if (track.artist?.tracksArtistId) {
                this.tracksArtistIds.add(String(track.artist.tracksArtistId));
            }
            if (track.artist?.artistId) {
                this.tracksArtistIds.add(String(track.artist.artistId));
            }
        }
        return tracks;
    }

    getCachedTracksTrack(id) {
        if (id == null) return null;
        return (
            this.tracksTrackCache.get(String(id)) ||
            this.tracksTrackCache.get(String(this.getTracksId(id, 'track'))) ||
            this.tracksTrackCache.get(String(this.getTracksId(id)))
        );
    }

    // Copies label/copyright from release results onto tracks that belong to
    // them, so combined searches can avoid re-fetching the same release.
    applyReleaseInfoFromAlbums(tracks, albums) {
        if (!Array.isArray(tracks) || tracks.length === 0) return tracks;
        if (!Array.isArray(albums) || albums.length === 0) return tracks;

        const releases = new Map();
        for (const album of albums) {
            const releaseId = String(album?.tracksReleaseId || album?.releaseId || album?.id || '');
            if (!releaseId || (!album.label && !album.copyright)) continue;
            releases.set(releaseId, album);
        }
        if (releases.size === 0) return tracks;

        for (const track of tracks) {
            const release = releases.get(this.getTrackReleaseId(track));
            if (!release) continue;
            track.label = track.label || release.label || '';
            track.copyright = track.copyright || release.copyright || '';
            if (!track.copyrights?.length) track.copyrights = release.copyrights || [];
            track.album = track.album || {};
            track.album.label = track.album.label || release.label || '';
            track.album.copyright = track.album.copyright || release.copyright || '';
            if (!track.album.copyrights?.length) track.album.copyrights = release.copyrights || [];
        }
        return tracks;
    }

    getTrackReleaseId(track) {
        const id =
            track?.album?.tracksReleaseId ||
            track?.album?.releaseId ||
            track?.album?.id ||
            track?.tracksReleaseId ||
            track?.releaseId;
        return id == null ? '' : String(id);
    }

    // Tracks returned by search do not include their release's label or
    // copyright, so resolve those (cached per release) before callers apply
    // content filters.
    async enrichTracksWithReleaseInfo(tracks, options = {}) {
        if (!Array.isArray(tracks) || tracks.length === 0) return tracks;

        const pendingIds = new Set();
        for (const track of tracks) {
            // Label alone is not enough: a release can be distributed by a
            // blocked label while its display label differs.
            if (!track || track.copyright || track.album?.copyright) continue;
            const releaseId = this.getTrackReleaseId(track);
            if (releaseId) pendingIds.add(releaseId);
        }
        if (pendingIds.size === 0) return tracks;

        const releaseIds = [...pendingIds];
        const infos = new Map();
        const concurrency = Math.max(1, Math.min(options.releaseInfoConcurrency || 4, releaseIds.length));
        let cursor = 0;

        const worker = async () => {
            while (cursor < releaseIds.length) {
                const releaseId = releaseIds[cursor++];
                try {
                    const info = await this.tracksStreamerAPI.getReleaseInfo(releaseId, { signal: options.signal });
                    if (info) infos.set(releaseId, info);
                } catch (error) {
                    if (error.name === 'AbortError') throw error;
                }
            }
        };

        await Promise.all(Array.from({ length: concurrency }, () => worker()));

        for (const track of tracks) {
            const info = infos.get(this.getTrackReleaseId(track));
            if (!info) continue;
            track.label = track.label || info.label || '';
            track.copyright = track.copyright || info.copyright || '';
            if (!track.copyrights?.length) track.copyrights = info.copyrights || [];
            track.album = track.album || {};
            track.album.label = track.album.label || info.label || '';
            track.album.copyright = track.album.copyright || info.copyright || '';
            if (!track.album.copyrights?.length) track.album.copyrights = info.copyrights || [];
        }
        return tracks;
    }

    async enrichAlbumsWithReleaseInfo(albums, options = {}) {
        if (!Array.isArray(albums) || albums.length === 0) return albums;

        const pendingIds = new Set();
        for (const album of albums) {
            if (!album || album.copyright) continue;
            const releaseId = album.tracksReleaseId || album.releaseId || album.id;
            if (releaseId) pendingIds.add(String(releaseId));
        }
        if (pendingIds.size === 0) return albums;

        const releaseIds = [...pendingIds];
        const infos = new Map();
        const concurrency = Math.max(1, Math.min(options.releaseInfoConcurrency || 4, releaseIds.length));
        let cursor = 0;

        const worker = async () => {
            while (cursor < releaseIds.length) {
                const releaseId = releaseIds[cursor++];
                try {
                    const info = await this.tracksStreamerAPI.getReleaseInfo(releaseId, { signal: options.signal });
                    if (info) infos.set(releaseId, info);
                } catch (error) {
                    if (error.name === 'AbortError') throw error;
                }
            }
        };

        await Promise.all(Array.from({ length: concurrency }, () => worker()));

        for (const album of albums) {
            const releaseId = String(album.tracksReleaseId || album.releaseId || album.id || '');
            const info = infos.get(releaseId);
            if (!info) continue;
            album.label = album.label || info.label || '';
            album.copyright = album.copyright || info.copyright || '';
            if (!album.copyrights?.length) album.copyrights = info.copyrights || [];
        }
        return albums;
    }

    cacheTracksResults(results) {
        this.cacheTracks(results.tracks?.items || []);
        for (const album of results.albums?.items || []) {
            if (album.tracksReleaseId) this.tracksAlbumIds.add(String(album.tracksReleaseId));
            if (album.releaseId) this.tracksAlbumIds.add(String(album.releaseId));
        }
        for (const artist of results.artists?.items || []) {
            if (artist.tracksArtistId) this.tracksArtistIds.add(String(artist.tracksArtistId));
            if (artist.artistId) this.tracksArtistIds.add(String(artist.artistId));
        }
        for (const playlist of results.playlists?.items || []) {
            if (playlist.tracksPlaylistId) this.tracksPlaylistIds.add(String(playlist.tracksPlaylistId));
            if (playlist.playlistId) this.tracksPlaylistIds.add(String(playlist.playlistId));
        }
        return results;
    }

    // Download methods
    async downloadTrack(id, quality, filename, options = {}) {
        const api = this.getAPI();
        const cleanId = this.stripProviderPrefix(id);
        return api.downloadTrack(cleanId, quality, filename, options);
    }

    // Similar/recommendation methods
    async getSimilarArtists(artistId) {
        const api = this.getAPI();
        const cleanId = this.stripProviderPrefix(artistId);
        return api.getSimilarArtists(cleanId);
    }

    async getArtistTopTracks(artistId, options = {}) {
        if (this.isTracksId(artistId, 'artist') || this.tracksArtistIds.has(String(artistId))) {
            const artist = await this.getArtist(this.getTracksId(artistId, 'artist'), 'tracks');
            const offset = options.offset || 0;
            const limit = options.limit || 15;
            const tracks = artist?.tracks || [];
            return {
                tracks: tracks.slice(offset, offset + limit),
                offset,
                limit,
                hasMore: offset + limit < tracks.length,
            };
        }
        return this.catalogAPI.getArtistTopTracks(artistId, options);
    }

    async getSimilarAlbums(albumId) {
        const cachedRelease = this.tracksStreamerAPI.releaseCache.get(String(this.getTracksId(albumId, 'album')));
        const release = cachedRelease?.album || cachedRelease;
        const artistName = release?.artist?.name || release?.artists?.[0]?.name;
        if (artistName) {
            try {
                const albums = await this.deezerRecs.similarAlbumsForArtist(artistName);
                return albums.filter((a) => String(a.id) !== String(release.id));
            } catch (error) {
                console.warn('[getSimilarAlbums] Deezer failed', error);
            }
        }
        const api = this.getAPI();
        const cleanId = this.stripProviderPrefix(albumId);
        return api.getSimilarAlbums(cleanId);
    }

    async getRecommendedAlbumsForTracks(tracks, limit = 12) {
        return this.deezerRecs.recommendedAlbums(tracks, limit);
    }

    async getRecommendedTracksForPlaylist(tracks, limit = 20, options = {}) {
        const catalogTracks = await this.deezerRecs.recommendedTracks(tracks, limit, options).catch((error) => {
            console.warn('[recommendations] Deezer failed', error);
            return [];
        });
        const excluded = new Set([
            ...tracks.map((track) => String(track.id)),
            ...Array.from(options.knownTrackIds || [], (id) => String(id)),
        ]);
        const combined = catalogTracks;
        const seen = new Set();
        return combined
            .filter((track) => {
                const id = String(track?.id || '');
                if (!id || excluded.has(id) || seen.has(id)) return false;
                seen.add(id);
                return true;
            })
            .slice(0, limit);
    }

    // Cache methods
    async clearCache() {
        await this.catalogAPI.clearCache();
        this.tracksStreamerAPI.clearCache();
        this.videoArtworkCache.clear();
        this.videoArtworkRequests.clear();
        this.tracksTrackCache.clear();
        this.tracksArtistCache.clear();
        this.tracksAlbumCache.clear();
        this.tracksPlaylistCache.clear();
        this.tracksEntityRequests.clear();
        this.tracksArtistIds.clear();
        this.tracksAlbumIds.clear();
        this.tracksPlaylistIds.clear();
    }

    getCacheStats() {
        return this.catalogAPI.getCacheStats();
    }

    // Settings accessor for compatibility
    get settings() {
        return this._settings;
    }
}

export const musicAPI = new MusicAPI();
