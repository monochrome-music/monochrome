// js/music-api.js

import { isLocalId, localLibrary } from './localLibrary.js';
import { LosslessAPI } from './api.js';
import { PodcastsAPI } from './podcasts-api.js';
import { musicProviderSettings, contentBlockingSettings } from './storage.js';
import { listenStream, resolveCatalogId } from './source-picker.js';
import { ensurePlaybackSession } from './playback-session.js';
import { TRACKS_API_BASE_URL, tracksStreamerAPI, extractTracksSuggestions, isSourceId } from './tracks-api.js';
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
    constructor(settings, deps = {}) {
        this.catalogAPI = deps.catalogAPI || new LosslessAPI(settings, deps);
        this.tracksStreamerAPI = deps.tracksStreamerAPI || tracksStreamerAPI;
        this.sourcePicker = deps.sourcePicker || { listenStream, resolveCatalogId };
        this.playbackSession = deps.playbackSession || { ensurePlaybackSession };
        this.deezerRecs = new DeezerRecommendations(this);
        this.podcastsAPI = new PodcastsAPI();
        this._settings = settings;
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
            if (import.meta.env.DEV) console.warn('[search] catalog unavailable', error);
        }
        const empty = () => ({ items: [], limit: 0, offset: 0, totalNumberOfItems: 0 });
        return { tracks: empty(), videos: empty(), artists: empty(), albums: empty(), playlists: empty() };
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
            if (import.meta.env.DEV) console.warn('[searchTracks] Tracks Streamer unavailable', error);
        }
        return { items: [], limit: 0, offset: 0, totalNumberOfItems: 0 };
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
            if (import.meta.env.DEV) console.warn('[searchArtists] Tracks Streamer unavailable', error);
        }
        return { items: [], limit: 0, offset: 0, totalNumberOfItems: 0 };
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
            if (import.meta.env.DEV) console.warn('[searchAlbums] Tracks Streamer unavailable', error);
        }
        return { items: [], limit: 0, offset: 0, totalNumberOfItems: 0 };
    }

    async searchPlaylists(_query, _options = {}) {
        return { items: [], limit: 0, offset: 0, totalNumberOfItems: 0 };
    }

    async searchVideos(_query, _options = {}) {
        return { items: [], limit: 0, offset: 0, totalNumberOfItems: 0 };
    }

    async searchSuggestions(query, options = {}) {
        try {
            const results = await this.tracksStreamerAPI.search(query, { signal: options.signal, hint: true });
            const items = contentBlockingSettings.filterTracks(
                (results?.tracks?.items || []).slice(0, options.limit || 8)
            );
            const suggestions = extractTracksSuggestions(items, query);
            if (suggestions && suggestions.length > 0) return suggestions;
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            if (import.meta.env.DEV) console.warn('[searchSuggestions] Tracks Streamer unavailable', error);
        }
        return [];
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
        if (isSourceId(id)) {
            const cached = this.getCachedTracksTrack(id);
            if (cached) return cached;
            const track = await this.tracksStreamerAPI.getTrack(id).catch(() => null);
            if (track) this.cacheTracks([track]);
            return track;
        }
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
            const fromCatalog = await this.tracksStreamerAPI.getTrack(id).catch(() => null);
            if (fromCatalog) {
                this.cacheTracks([fromCatalog]);
                return fromCatalog;
            }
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
        if (isLocalId(id)) {
            await localLibrary.whenReady();
            return localLibrary.getAlbum(id);
        }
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
        if (isLocalId(id)) {
            await localLibrary.whenReady();
            return localLibrary.getArtist(id);
        }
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

        // The backend picks the source per /listen attempt.
        const cid = await this.sourcePicker.resolveCatalogId(id, track, this.tracksStreamerAPI, quality);
        if (!cid) throw new Error(`Could not resolve stream URL for track ID: ${id}`);
        await this.playbackSession.ensurePlaybackSession();
        return this.sourcePicker.listenStream(cid, quality, { track, attempt: options?.attempt || 0 });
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
            return '/images/cover_placeholder.svg';
        }
        if (typeof id === 'string' && /^(?:https?:|blob:|data:|assets\/)/.test(id)) {
            return id;
        }
        return this.catalogAPI.getCoverUrl(this.stripProviderPrefix(id), size);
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

    getArtistPictureUrl(id, size = '320') {
        if (!id) {
            return '/images/cover_placeholder.svg';
        }
        if (typeof id === 'string' && /^(?:https?:|blob:|data:|assets\/)/.test(id)) return id;
        return this.catalogAPI.getArtistPictureUrl(this.stripProviderPrefix(id), size);
    }

    extractStreamUrlFromManifest(manifest) {
        return this.catalogAPI.extractStreamUrlFromManifest(manifest);
    }

    async catalogEntityId(track, kind, id) {
        if (id == null || !/^\d{1,12}$/.test(String(id)) || !track?.title) return id;
        const match = await this.deezerRecs.searchMatchTrack(track).catch(() => null);
        if (!match) return kind === 'album' ? ((await this.findAlbumByTitle(track)) ?? id) : id;
        if (kind === 'album') return match.album?.id || id;
        const artists = [match.artist, ...(match.artists || [])].filter((a) => a?.id);
        const wanted = [track.artist, ...(track.artists || [])].find((a) => String(a?.id) === String(id))?.name;
        const hit = wanted && artists.find((a) => a.name?.toLowerCase() === wanted.toLowerCase());
        return (hit || artists[0])?.id || id;
    }

    async findAlbumByTitle(track) {
        const title = track.album?.title;
        if (!title) return null;
        const artist = (track.artist?.name || track.artists?.[0]?.name || '').toLowerCase();
        const norm = (v) =>
            String(v || '')
                .toLowerCase()
                .replace(/\s+/g, ' ')
                .trim();
        const loose = (v) =>
            String(v || '')
                .replace(/[º°ª]/g, '')
                .normalize('NFKD')
                .toLowerCase()
                .replace(/\s*[([].*?[)\]]/g, '')
                .replace(/\p{M}|[^\p{L}\p{N}]+/gu, '');
        const res = await this.searchAlbums(`${artist} ${title}`.trim()).catch(() => null);
        const items = res?.items || [];
        const artistOf = (a) => a.artist?.name || a.artists?.[0]?.name;
        const hit =
            items.find((a) => norm(a.title) === norm(title) && (!artist || norm(artistOf(a)) === norm(artist))) ||
            items.find((a) => loose(a.title) === loose(title) && (!artist || loose(artistOf(a)) === loose(artist)));
        return hit?.id ?? null;
    }

    async resolveLegacyAlbum(id, hint) {
        if (!/^\d{1,12}$/.test(String(id)) || !hint?.title) return null;
        return this.findAlbumByTitle({ album: { title: hint.title }, artist: hint.artist, artists: hint.artists });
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
        if (isSourceId(id)) return true;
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

    /** Loads label and copyright details for releases, a few at a time. Releases that fail are left out. */
    async fetchReleaseInfos(releaseIds, options) {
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
        return infos;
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

        const infos = await this.fetchReleaseInfos([...pendingIds], options);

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

        const infos = await this.fetchReleaseInfos([...pendingIds], options);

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
