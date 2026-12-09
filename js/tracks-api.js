import { ensurePlaybackSession, withPlaybackSession } from './playback-session.js';
// js/tracks-api.js

/**
 * API client and normalizers for Music API Proxy & Track Streamer (Rust port).
 * Public Host: https://tracks.monochrome.st
 */

export const TRACKS_API_BASE_URL = 'https://search-api.monochrome.st/default';
export const CATALOG_API_BASE_URL = 'https://search-api.monochrome.st/catalog';

export const isSourceId = (id) => /^(?:newapi|fallback2?):[\w-]+$/.test(String(id || ''));
const isForeignSourceId = (id) => /^fallback2?:[\w-]+$/.test(String(id || ''));

const FLAC_TAG_WINDOW_BYTES = 64 * 1024;

const _textDecoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;

const decodeVorbisComments = (bytes) => {
    if (!_textDecoder || bytes.length < 8) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 0;
    const readUint32 = () => {
        if (offset + 4 > bytes.length) throw new RangeError('Vorbis comment truncated');
        const value = view.getUint32(offset, true);
        offset += 4;
        return value;
    };

    const vendorLength = readUint32();
    offset += vendorLength;
    const count = readUint32();
    const tags = {};

    for (let i = 0; i < count; i += 1) {
        const length = readUint32();
        if (offset + length > bytes.length) break;
        const entry = _textDecoder.decode(bytes.subarray(offset, offset + length));
        offset += length;
        const separator = entry.indexOf('=');
        if (separator <= 0) continue;
        const key = entry.slice(0, separator).toUpperCase();
        const value = entry.slice(separator + 1);
        (tags[key] ||= []).push(value);
    }

    return tags;
};

/**
 * Reads Vorbis comments out of the leading FLAC metadata blocks.
 * Returns a map of upper-cased tag names to value arrays, or null when the
 * buffer does not contain a complete comment block.
 */
export function parseFlacVorbisTags(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (bytes.length < 8) return null;
    if (bytes[0] !== 0x66 || bytes[1] !== 0x4c || bytes[2] !== 0x61 || bytes[3] !== 0x43) return null;

    let offset = 4;
    while (offset + 4 <= bytes.length) {
        const type = bytes[offset] & 0x7f;
        const isLast = (bytes[offset] & 0x80) !== 0;
        const length = (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
        const bodyStart = offset + 4;
        const bodyEnd = bodyStart + length;

        if (type === 4) {
            if (bodyEnd > bytes.length) return null;
            return decodeVorbisComments(bytes.subarray(bodyStart, bodyEnd));
        }
        if (type === 127) return null;

        offset = bodyEnd;
        if (isLast || offset + 4 > bytes.length) return null;
    }

    return null;
}

/**
 * Cleans and normalizes string for fuzzy title/artist matching.
 * @param {string} str
 * @returns {string}
 */
export function cleanString(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\b(feat|featuring|ft)\.?\s+.*$/i, '')
        .replace(/[\(\[\{].*?[\)\]\}]/g, '')
        .replace(/[^a-z0-9]/g, '')
        .trim();
}

/**
 * Normalizes a raw track from tracks.monochrome.st.
 * @param {Object} item
 * @returns {Object} Normalized track
 */
export function normalizeTracksTrack(item) {
    if (!item) return null;
    const trackId = String(item.trackId || item.id || '');
    const id = trackId;

    const artistId = item.artistIds?.[0] || item.artists?.[0]?.artistId || item.artists?.[0]?.id || '';
    const artistName =
        item.artistNames?.[0] || item.artists?.[0]?.name || item.artists?.[0]?.displayName || 'Unknown Artist';

    const primaryArtist = {
        id: artistId ? String(artistId) : '',
        artistId: artistId ? String(artistId) : '',
        tracksArtistId: artistId ? String(artistId) : '',
        name: artistName,
        avatar: item.artists?.[0]?.avatar || null,
        picture: item.artists?.[0]?.avatar || null,
        provider: 'tracks',
        _href: artistId ? `/artist/${artistId}` : '',
    };

    let artists = [];
    if (Array.isArray(item.artists) && item.artists.length > 0) {
        artists = item.artists.map((a) => {
            const aid = String(a.artistId || a.id || '');
            return {
                id: aid ? String(aid) : '',
                artistId: aid,
                tracksArtistId: aid,
                name: a.name || a.displayName || 'Unknown Artist',
                avatar: a.avatar || null,
                picture: a.avatar || null,
                provider: 'tracks',
                _href: aid ? `/artist/${aid}` : '',
            };
        });
    } else if (Array.isArray(item.artistIds) && item.artistIds.length > 0) {
        artists = item.artistIds.map((aid, idx) => ({
            id: String(aid),
            artistId: String(aid),
            tracksArtistId: String(aid),
            name: item.artistNames?.[idx] || 'Unknown Artist',
            provider: 'tracks',
            _href: `/artist/${aid}`,
        }));
    }
    if (artists.length === 0) {
        artists = [primaryArtist];
    }

    const releaseId = item.releaseId ? String(item.releaseId) : '';
    const artwork = item.artwork || item.cover || '';
    const albumTitle = item.albumTitle || item.releaseTitle || (item.release && item.release.title) || '';
    const label = item.label || '';
    const copyright = item.copyright || item.copyrights?.[0]?.text || '';

    const album = {
        id: releaseId,
        releaseId,
        tracksReleaseId: releaseId,
        title: albumTitle,
        cover: artwork,
        releaseDate: item.releaseDate || '',
        label,
        copyright,
        copyrights: item.copyrights || [],
        _href: releaseId ? `/album/${releaseId}` : '',
    };

    const durationSeconds =
        item.duration != null
            ? item.duration > 1000
                ? Math.round(item.duration / 1000)
                : Math.round(item.duration)
            : 0;

    return {
        id,
        trackId,
        tracksTrackId: trackId,
        recordingId: item.recordingId ? String(item.recordingId) : null,
        provider: 'tracks',
        type: 'track',
        title: item.title || 'Unknown Title',
        duration: durationSeconds,
        explicit: Boolean(item.explicit),
        isrc: item.isrc || '',
        artist: primaryArtist,
        artists,
        album,
        cover: artwork,
        image: artwork,
        imageId: artwork,
        releaseDate: item.releaseDate || '',
        label,
        copyright,
        copyrights: item.copyrights || [],
        trackNumber: item.trackNumber || 1,
        volumeNumber: item.discNumber || 1,
        discNumber: item.discNumber || 1,
        isUnavailable: item.playable === false,
        audioModes: ['LOSSLESS', 'STEREO'],
        audioQuality: 'LOSSLESS',
        url: `${TRACKS_API_BASE_URL}/track/${trackId}`,
        _href: `/track/${trackId}`,
    };
}

/**
 * Normalizes a release/album from tracks.monochrome.st.
 * @param {Object} item
 * @returns {Object} Normalized album
 */
export function normalizeTracksRelease(item) {
    if (!item) return null;
    const releaseId = String(item.releaseId || item.id || '');
    const id = releaseId;

    const artistId = item.artistIds?.[0] || item.artists?.[0]?.artistId || item.artists?.[0]?.id || '';
    const artistName =
        item.artistNames?.[0] || item.artists?.[0]?.name || item.artists?.[0]?.displayName || 'Unknown Artist';

    const primaryArtist = {
        id: artistId ? String(artistId) : '',
        artistId: artistId ? String(artistId) : '',
        tracksArtistId: artistId ? String(artistId) : '',
        name: artistName,
        avatar: item.artists?.[0]?.avatar || null,
        provider: 'tracks',
        _href: artistId ? `/artist/${artistId}` : '',
    };

    const artists =
        Array.isArray(item.artists) && item.artists.length > 0
            ? item.artists.map((a) => {
                  const aid = String(a.artistId || a.id || '');
                  return {
                      id: aid ? String(aid) : '',
                      artistId: aid,
                      tracksArtistId: aid,
                      name: a.name || a.displayName || 'Unknown Artist',
                      avatar: a.avatar || null,
                      provider: 'tracks',
                      _href: aid ? `/artist/${aid}` : '',
                  };
              })
            : [primaryArtist];

    const artwork = item.artwork || item.cover || '';
    const trackCount = item.trackCount || (Array.isArray(item.tracks) ? item.tracks.length : 0);

    return {
        id,
        releaseId,
        tracksReleaseId: releaseId,
        provider: 'tracks',
        title: item.title || 'Unknown Album',
        artist: primaryArtist,
        artists,
        cover: artwork,
        image: artwork,
        imageId: artwork,
        explicit: Boolean(item.explicit),
        releaseDate: item.releaseDate || '',
        numberOfTracks: trackCount,
        trackCount,
        type: item.releaseType || 'ALBUM',
        upc: item.upc || item.gtin || '',
        label: item.label || '',
        copyright: item.copyrights?.[0]?.text || '',
        copyrights: Array.isArray(item.copyrights) ? item.copyrights : [],
        _href: `/album/${releaseId}`,
    };
}

/**
 * Normalizes an artist from tracks.monochrome.st.
 * @param {Object} item
 * @returns {Object} Normalized artist
 */
export function normalizeTracksArtist(item) {
    if (!item) return null;
    const artistId = String(item.artistId || item.id || '');
    const id = artistId;
    const picture = item.avatar || item.picture || null;
    const name = item.displayName || item.name || 'Unknown Artist';

    return {
        id,
        artistId,
        tracksArtistId: artistId,
        provider: 'tracks',
        name,
        displayName: name,
        username: item.username || '',
        picture,
        avatar: picture,
        banner: item.banner || null,
        biography: item.bio || item.biography || '',
        popularity: 0,
        artistRoles: [],
        _href: `/artist/${artistId}`,
    };
}

/**
 * Normalizes a playlist from tracks.monochrome.st.
 * @param {Object} item
 * @returns {Object} Normalized playlist
 */
export function normalizeTracksPlaylist(item) {
    if (!item) return null;
    const playlistId = String(item.playlistId || item.id || '');
    const id = playlistId;
    const image = typeof item.thumbnail === 'string' && item.thumbnail.startsWith('http') ? item.thumbnail : '';

    return {
        id,
        playlistId,
        tracksPlaylistId: playlistId,
        uuid: id,
        provider: 'tracks',
        title: item.title || 'Unknown Playlist',
        description: item.description || '',
        image,
        numberOfTracks: item.trackCount || 0,
        ownerName: item.ownerId || 'curator',
        _href: `/playlist/${playlistId}`,
    };
}

/**
 * Normalizes unified search results from tracks.monochrome.st.
 * @param {Object} response
 * @returns {Object} Standardized search results for UI consumption
 */
export function normalizeTracksSearchResults(response = {}) {
    const rawTracks = response.tracks || [];
    const rawReleases = response.releases || [];
    const rawArtists = response.artists || [];
    const rawPlaylists = response.playlists || [];

    return {
        tracks: {
            items: rawTracks.map(normalizeTracksTrack).filter(Boolean),
            limit: rawTracks.length,
            offset: 0,
            totalNumberOfItems: rawTracks.length,
        },
        albums: {
            items: rawReleases.map(normalizeTracksRelease).filter(Boolean),
            limit: rawReleases.length,
            offset: 0,
            totalNumberOfItems: rawReleases.length,
        },
        artists: {
            items: rawArtists.map(normalizeTracksArtist).filter(Boolean),
            limit: rawArtists.length,
            offset: 0,
            totalNumberOfItems: rawArtists.length,
        },
        playlists: {
            items: rawPlaylists.map(normalizeTracksPlaylist).filter(Boolean),
            limit: rawPlaylists.length,
            offset: 0,
            totalNumberOfItems: rawPlaylists.length,
        },
        videos: {
            items: [],
            limit: 0,
            offset: 0,
            totalNumberOfItems: 0,
        },
    };
}

/**
 * Extracts search suggestions from tracks search results.
 * @param {Object|Array} results
 * @param {string} query
 * @returns {Array} List of suggestion objects
 */
export function extractTracksSuggestions(results, query) {
    const suggestions = [];
    const seen = new Set();

    const normalizedQuery = (query || '').trim().toLowerCase();
    if (normalizedQuery) {
        suggestions.push({
            kind: 'term',
            searchTerm: query.trim(),
            displayTerm: query.trim(),
        });
        seen.add(normalizedQuery);
    }

    const rawTracks = Array.isArray(results) ? results : results?.tracks?.items || results?.tracks || [];

    for (const raw of rawTracks) {
        if (!raw) continue;
        const track = raw.tracksTrackId ? raw : normalizeTracksTrack(raw);
        if (!track || !track.title) continue;

        const key = `track:${track.tracksTrackId || track.id}`;
        if (seen.has(key)) continue;
        seen.add(key);

        suggestions.push({
            kind: 'song',
            searchTerm: track.title,
            displayTerm: track.title,
            subtitle: track.artist?.name || '',
            image: track.cover || '',
            track,
        });

        if (suggestions.length >= 8) break;
    }

    return suggestions;
}

/**
 * Scores a candidate track against a target track for playback streaming resolution.
 * @param {Object} candidate
 * @param {Object} target
 * @returns {number} Score (higher is better, 100+ is a strong match)
 */
export function scoreTrackCandidate(candidate, target) {
    if (!candidate || !target) return 0;

    // 1. Exact ISRC match is definitive
    const targetIsrc = (target.isrc || '').trim().toLowerCase();
    const candidateIsrc = (candidate.isrc || '').trim().toLowerCase();
    if (targetIsrc && candidateIsrc && targetIsrc === candidateIsrc) {
        return 200;
    }

    let score = 0;
    const targetTitleClean = cleanString(target.title);
    const candidateTitleClean = cleanString(candidate.title);

    if (targetTitleClean && candidateTitleClean) {
        if (targetTitleClean === candidateTitleClean) {
            score += 100;
        } else if (targetTitleClean.includes(candidateTitleClean) || candidateTitleClean.includes(targetTitleClean)) {
            score += 65;
        }
    }

    const targetArtistName = cleanString(target.artist?.name || target.artists?.[0]?.name || target.artist || '');
    const candidateArtistNames = (candidate.artistNames || [candidate.artist?.name || '']).map(cleanString);

    if (targetArtistName) {
        const hasArtistMatch = candidateArtistNames.some(
            (cName) =>
                cName === targetArtistName || cName.includes(targetArtistName) || targetArtistName.includes(cName)
        );
        if (hasArtistMatch) {
            score += 50;
        }
    }

    // Check duration similarity (within 6 seconds)
    const targetDur = target.duration > 1000 ? Math.round(target.duration / 1000) : Math.round(target.duration || 0);
    const candDur =
        candidate.duration > 1000 ? Math.round(candidate.duration / 1000) : Math.round(candidate.duration || 0);

    if (targetDur > 0 && candDur > 0) {
        const diff = Math.abs(targetDur - candDur);
        if (diff <= 3) score += 25;
        else if (diff <= 7) score += 10;
    }

    return score;
}

/**
 * TracksStreamerAPI - Client for the Rust Music API Proxy & Track Streamer.
 */
// Label/copyright per release, kept across page loads so content filtering
// doesn't refetch every release on each visit.
class PersistentReleaseInfoCache extends Map {
    static KEY = 'release-info-cache-v1';
    static MAX = 3000;

    constructor() {
        super();
        try {
            const stored = JSON.parse(localStorage.getItem(PersistentReleaseInfoCache.KEY) || '[]');
            for (const [id, info] of stored) super.set(id, info);
        } catch {
            /* ignore corrupt cache */
        }
        this.saveTimer = null;
    }

    set(id, info) {
        super.set(id, {
            id,
            label: info?.label || '',
            copyright: info?.copyright || '',
            copyrights: info?.copyrights || [],
        });
        while (this.size > PersistentReleaseInfoCache.MAX) this.delete(this.keys().next().value);
        if (!this.saveTimer && typeof localStorage !== 'undefined') {
            this.saveTimer = setTimeout(() => {
                this.saveTimer = null;
                try {
                    localStorage.setItem(PersistentReleaseInfoCache.KEY, JSON.stringify([...this.entries()]));
                } catch {
                    /* quota */
                }
            }, 2000);
        }
        return this;
    }
}

export class TracksStreamerAPI {
    constructor(baseUrl = TRACKS_API_BASE_URL, catalogUrl = CATALOG_API_BASE_URL) {
        this.baseUrl = baseUrl.replace(/\/+$/, '');
        this.catalogUrl = catalogUrl.replace(/\/+$/, '');
        this.searchCache = new Map();
        this.trackCache = new Map();
        this.releaseCache = new Map();
        this.releaseInfoCache = new PersistentReleaseInfoCache();
        this.trackInfoFromStreamCache = new Map();
        this.artistCache = new Map();
        this.resolutionCache = new Map();
        this.pendingRequests = new Map();
    }

    /**
     * Internal fetch with retries on transient errors (502, 503, 504).
     */
    async fetchWithRetry(url, options = {}, retries = 2) {
        let lastError = null;
        for (let attempt = 0; attempt <= retries; attempt++) {
            try {
                const response = await fetch(url, {
                    ...options,
                    headers: {
                        Accept: 'application/json',
                        ...(options.headers || {}),
                    },
                });

                if (
                    (response.status === 502 || response.status === 503 || response.status === 504) &&
                    attempt < retries
                ) {
                    await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
                    continue;
                }

                return response;
            } catch (err) {
                lastError = err;
                if (err.name === 'AbortError') throw err;
                if (attempt < retries) {
                    await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
                    continue;
                }
            }
        }
        throw lastError || new Error(`Failed to fetch ${url}`);
    }

    async fetchCatalog(path, options = {}, legacy = true) {
        try {
            const response = await this.fetchWithRetry(`${this.catalogUrl}${path}`, options);
            if (response.ok || !legacy || response.status === 400) return response;
        } catch (error) {
            if (error.name === 'AbortError' || !legacy) throw error;
        }
        return this.fetchWithRetry(`${this.baseUrl}${path}`, options);
    }

    async getTrack(trackId, options = {}) {
        const id = String(trackId || '');
        if (!id) return null;
        if (this.trackCache.has(id)) return this.trackCache.get(id);
        const response = await this.fetchCatalog(
            `/tracks/${encodeURIComponent(id)}`,
            { signal: options.signal },
            false
        );
        if (!response.ok) return null;
        const track = normalizeTracksTrack(await response.json());
        if (track) {
            this.trackCache.set(id, track);
            this.trackCache.set(String(track.id), track);
        }
        return track;
    }

    /**
     * Unified search across tracks, releases, artists, and playlists.
     * Upstream: GET /search?q=:query
     */
    async search(query, options = {}) {
        const cleanQuery = (query || '').trim();
        if (!cleanQuery) {
            return normalizeTracksSearchResults({});
        }

        const cacheKey = `search:${cleanQuery.toLowerCase()}`;
        if (!options.skipCache && this.searchCache.has(cacheKey)) {
            return this.searchCache.get(cacheKey);
        }

        if (this.pendingRequests.has(cacheKey)) {
            return this.pendingRequests.get(cacheKey);
        }

        const request = (async () => {
            const response = await this.fetchCatalog(`/search?q=${encodeURIComponent(cleanQuery)}`, {
                signal: options.signal,
            });
            if (!response.ok) {
                throw new Error(`Search request failed with status: ${response.status}`);
            }

            const data = await response.json();
            const normalized = normalizeTracksSearchResults(data);

            // Index tracks, releases, and artists in local caches
            for (const track of normalized.tracks.items) {
                this.trackCache.set(String(track.tracksTrackId), track);
                this.trackCache.set(String(track.id), track);
            }
            for (const release of normalized.albums.items) {
                this.releaseCache.set(String(release.tracksReleaseId), release);
            }
            for (const artist of normalized.artists.items) {
                this.artistCache.set(String(artist.tracksArtistId), artist);
            }

            this.searchCache.set(cacheKey, normalized);
            if (this.searchCache.size > 100) {
                this.searchCache.delete(this.searchCache.keys().next().value);
            }
            return normalized;
        })();

        this.pendingRequests.set(cacheKey, request);
        try {
            return await request;
        } finally {
            this.pendingRequests.delete(cacheKey);
        }
    }

    /**
     * Track-specific search with optional limit.
     * Upstream: GET /search/tracks?q=:query&limit=:limit
     */
    async searchTracks(query, options = {}) {
        const cleanQuery = (query || '').trim();
        if (!cleanQuery) return { items: [] };

        const limit = options.limit || 20;
        const cacheKey = `tracks:${cleanQuery.toLowerCase()}:${limit}`;
        if (!options.skipCache && this.searchCache.has(cacheKey)) {
            return this.searchCache.get(cacheKey);
        }

        const response = await this.fetchCatalog(`/search/tracks?q=${encodeURIComponent(cleanQuery)}&limit=${limit}`, {
            signal: options.signal,
        });
        if (!response.ok) {
            throw new Error(`Track search failed with status: ${response.status}`);
        }

        const data = await response.json();
        const rawTracks = data.tracks || [];
        const items = rawTracks.map(normalizeTracksTrack).filter(Boolean);

        for (const track of items) {
            this.trackCache.set(String(track.tracksTrackId), track);
            this.trackCache.set(String(track.id), track);
        }

        const result = {
            items,
            limit: items.length,
            offset: 0,
            totalNumberOfItems: items.length,
        };

        this.searchCache.set(cacheKey, result);
        return result;
    }

    /**
     * Release-specific search with optional limit.
     * Upstream: GET /search/releases?q=:query&limit=:limit
     */
    async searchAlbums(query, options = {}) {
        const cleanQuery = (query || '').trim();
        if (!cleanQuery) return { items: [] };

        const limit = options.limit || 20;
        const cacheKey = `releases:${cleanQuery.toLowerCase()}:${limit}`;
        if (!options.skipCache && this.searchCache.has(cacheKey)) {
            return this.searchCache.get(cacheKey);
        }

        const response = await this.fetchCatalog(
            `/search/releases?q=${encodeURIComponent(cleanQuery)}&limit=${limit}`,
            { signal: options.signal }
        );
        if (!response.ok) {
            throw new Error(`Release search failed with status: ${response.status}`);
        }

        const data = await response.json();
        const rawReleases = data.releases || [];
        const items = rawReleases.map(normalizeTracksRelease).filter(Boolean);

        for (const release of items) {
            this.releaseCache.set(String(release.tracksReleaseId), release);
        }

        const result = {
            items,
            limit: items.length,
            offset: 0,
            totalNumberOfItems: items.length,
        };

        this.searchCache.set(cacheKey, result);
        return result;
    }

    /**
     * Artist-specific search with optional limit.
     * Upstream: GET /search/artists?q=:query&limit=:limit
     */
    async searchArtists(query, options = {}) {
        const cleanQuery = (query || '').trim();
        if (!cleanQuery) return { items: [] };

        const limit = options.limit || 20;
        const cacheKey = `artists:${cleanQuery.toLowerCase()}:${limit}`;
        if (!options.skipCache && this.searchCache.has(cacheKey)) {
            return this.searchCache.get(cacheKey);
        }

        const response = await this.fetchCatalog(`/search/artists?q=${encodeURIComponent(cleanQuery)}&limit=${limit}`, {
            signal: options.signal,
        });
        if (!response.ok) {
            throw new Error(`Artist search failed with status: ${response.status}`);
        }

        const data = await response.json();
        const rawArtists = data.artists || [];
        const items = rawArtists.map(normalizeTracksArtist).filter(Boolean);

        for (const artist of items) {
            this.artistCache.set(String(artist.tracksArtistId), artist);
        }

        const result = {
            items,
            limit: items.length,
            offset: 0,
            totalNumberOfItems: items.length,
        };

        this.searchCache.set(cacheKey, result);
        return result;
    }

    /**
     * Search suggestions for search autocomplete dropdown.
     */
    async suggestions(query, options = {}) {
        const cleanQuery = (query || '').trim();
        if (!cleanQuery) return [];

        try {
            const results = await this.searchTracks(cleanQuery, {
                limit: options.limit || 8,
                signal: options.signal,
            });
            return extractTracksSuggestions(results.items, cleanQuery);
        } catch {
            return [
                {
                    kind: 'term',
                    searchTerm: cleanQuery,
                    displayTerm: cleanQuery,
                },
            ];
        }
    }

    /**
     * Reads the leading FLAC metadata of a catalog track to recover its title,
     * artists, album and copyright. The catalog has no track-metadata route, so
     * this is the only way to resolve a track that was opened by direct link.
     * Upstream: GET /track/:id with a byte range request.
     */
    async getTrackInfoFromStream(trackId, options = {}) {
        const id = String(trackId || '').replace(/^tracks:(?:track:)?/, '');
        if (!id) return null;
        if (this.trackInfoFromStreamCache.has(id)) return this.trackInfoFromStreamCache.get(id);

        await ensurePlaybackSession();
        const response = await this.fetchWithRetry(
            withPlaybackSession(`${this.baseUrl}/track/${encodeURIComponent(id)}`),
            {
                signal: options.signal,
                headers: {
                    Accept: 'application/octet-stream',
                    Range: `bytes=0-${FLAC_TAG_WINDOW_BYTES - 1}`,
                },
            },
            1
        );

        // Without a partial response the server would send the whole track.
        if (!response.ok || response.status !== 206) return null;

        const buffer = await response.arrayBuffer();
        const tags = parseFlacVorbisTags(buffer);
        if (!tags?.TITLE?.length) return null;

        const track = normalizeTracksTrack({
            id,
            trackId: id,
            title: tags.TITLE[0],
            artistNames: (tags.ARTIST || []).filter(Boolean),
            albumTitle: tags.ALBUM?.[0] || '',
            releaseDate: tags.DATE?.[0] || '',
            copyright: tags.COPYRIGHT?.[0] || '',
            isrc: tags.ISRC?.[0] || '',
            trackNumber: Number(tags.TRACKNUMBER?.[0]) || 1,
            discNumber: Number(tags.DISCNUMBER?.[0]) || 1,
        });

        if (!track) return null;
        this.trackInfoFromStreamCache.set(id, track);
        this.trackCache.set(id, track);
        return track;
    }

    /**
     * Fetches just the label/copyright metadata for a release.
     * Upstream: GET /releases/:id
     */
    async getReleaseInfo(releaseId, options = {}) {
        const id = String(releaseId).replace(/^tracks:(?:album:)?/, '');
        if (!id) return null;

        if (this.releaseInfoCache.has(id)) return this.releaseInfoCache.get(id);

        const cachedAlbum = this.releaseCache.get(id)?.album;
        if (cachedAlbum) {
            const info = {
                id,
                label: cachedAlbum.label || '',
                copyright: cachedAlbum.copyright || '',
                copyrights: cachedAlbum.copyrights || [],
            };
            this.releaseInfoCache.set(id, info);
            return info;
        }

        if (isForeignSourceId(id)) {
            const info = { id, label: this.releaseCache.get(id)?.label || '', copyright: '', copyrights: [] };
            this.releaseInfoCache.set(id, info);
            return info;
        }

        const requestKey = `release-info:${id}`;
        if (this.pendingRequests.has(requestKey)) {
            return this.pendingRequests.get(requestKey);
        }

        const request = (async () => {
            const response = await this.fetchCatalog(`/releases/${encodeURIComponent(id)}`, {
                signal: options.signal,
            });
            if (!response.ok) {
                throw new Error(`Release info fetch failed with status: ${response.status}`);
            }

            const data = await response.json();
            const copyrights = Array.isArray(data.copyrights) ? data.copyrights : [];
            const info = {
                id,
                label: data.label || '',
                copyright: copyrights[0]?.text || '',
                copyrights,
            };
            this.releaseInfoCache.set(id, info);
            return info;
        })();

        this.pendingRequests.set(requestKey, request);
        try {
            return await request;
        } finally {
            this.pendingRequests.delete(requestKey);
        }
    }

    /**
     * Fetches album/release information by ID.
     * Upstream: GET /releases/:id
     */
    async getAlbum(releaseId, options = {}) {
        const id = String(releaseId).replace(/^tracks:(?:album:)?/, '');
        if (this.releaseCache.has(id)) {
            const cached = this.releaseCache.get(id);
            if (cached.tracks && cached.album) return cached;
        }

        const requestKey = `release:${id}`;
        if (this.pendingRequests.has(requestKey)) {
            return this.pendingRequests.get(requestKey);
        }

        const request = (async () => {
            const response = await this.fetchCatalog(
                `/releases/${encodeURIComponent(id)}`,
                { signal: options.signal },
                !isSourceId(id)
            );
            if (!response.ok) {
                throw new Error(`Album fetch failed with status: ${response.status}`);
            }

            const data = await response.json();
            const album = normalizeTracksRelease(data);
            const copyrights = Array.isArray(data.copyrights) ? data.copyrights : [];
            const releaseInfo = {
                id,
                label: data.label || '',
                copyright: copyrights[0]?.text || '',
                copyrights,
            };
            this.releaseInfoCache.set(id, releaseInfo);

            const tracks = (data.tracks || []).map((t) => {
                return normalizeTracksTrack({
                    ...t,
                    releaseId: data.releaseId || id,
                    albumTitle: data.title,
                    releaseDate: data.releaseDate,
                    artwork: t.artwork || data.artwork,
                    label: releaseInfo.label,
                    copyright: releaseInfo.copyright,
                    copyrights: releaseInfo.copyrights,
                });
            });

            for (const track of tracks) {
                this.trackCache.set(String(track.tracksTrackId), track);
                this.trackCache.set(String(track.id), track);
            }

            const result = { album, tracks };
            this.releaseCache.set(id, result);
            return result;
        })();

        this.pendingRequests.set(requestKey, request);
        try {
            return await request;
        } finally {
            this.pendingRequests.delete(requestKey);
        }
    }

    /**
     * Fetches artist profile, discography, and biography.
     * Upstream: GET /artists/:id
     */
    async getArtist(artistId, options = {}) {
        const id = String(artistId).replace(/^tracks:(?:artist:)?/, '');
        if (this.artistCache.has(id)) {
            const cached = this.artistCache.get(id);
            if (cached.albums || cached.tracks) return cached;
        }

        const requestKey = `artist:${id}`;
        if (this.pendingRequests.has(requestKey)) {
            return this.pendingRequests.get(requestKey);
        }

        const request = (async () => {
            const response = await this.fetchCatalog(
                `/artists/${encodeURIComponent(id)}`,
                { signal: options.signal },
                !isSourceId(id)
            );
            if (!response.ok) {
                throw new Error(`Artist fetch failed with status: ${response.status}`);
            }

            const data = await response.json();
            const artist = normalizeTracksArtist(data);

            const albums = (data.albums || []).map(normalizeTracksRelease).filter(Boolean);
            const eps = (data.singles || []).map(normalizeTracksRelease).filter(Boolean);
            const compilations = (data.compilations || []).map(normalizeTracksRelease).filter(Boolean);

            // Release metadata (label/copyright) lets the client hide blocked
            // labels even when a track response does not carry it itself.
            const releaseInfoById = new Map();
            for (const release of [...(data.albums || []), ...(data.singles || []), ...(data.compilations || [])]) {
                const releaseId = String(release.releaseId || release.id || '');
                if (!releaseId) continue;
                const copyrights = Array.isArray(release.copyrights) ? release.copyrights : [];
                releaseInfoById.set(releaseId, {
                    label: release.label || '',
                    copyright: copyrights[0]?.text || '',
                    copyrights,
                });
            }

            const withReleaseInfo = (track) => {
                const releaseId = String(
                    track.releaseId || track.album?.tracksReleaseId || track.album?.releaseId || ''
                );
                const info = releaseInfoById.get(releaseId);
                if (!info) return track;
                track.label = track.label || info.label;
                track.copyright = track.copyright || info.copyright;
                if (!track.copyrights?.length) track.copyrights = info.copyrights;
                if (track.album) {
                    track.album.label = track.album.label || info.label;
                    track.album.copyright = track.album.copyright || info.copyright;
                    if (!track.album.copyrights?.length) track.album.copyrights = info.copyrights;
                }
                return track;
            };

            const rawTopTracks = data.topTracks || [];
            let topTracks = rawTopTracks.map(normalizeTracksTrack).filter(Boolean).map(withReleaseInfo);

            // If topTracks was empty, extract up to 10 sample tracks from albums/singles
            if (topTracks.length === 0) {
                const sampleTracks = [];
                for (const rel of [...(data.albums || []), ...(data.singles || [])]) {
                    if (Array.isArray(rel.tracks)) {
                        for (const trk of rel.tracks) {
                            sampleTracks.push(
                                normalizeTracksTrack({
                                    ...trk,
                                    releaseId: rel.releaseId,
                                    albumTitle: rel.title,
                                    artwork: trk.artwork || rel.artwork,
                                })
                            );
                            if (sampleTracks.length >= 10) break;
                        }
                    }
                    if (sampleTracks.length >= 10) break;
                }
                topTracks = sampleTracks.map(withReleaseInfo);
            }

            for (const track of topTracks) {
                this.trackCache.set(String(track.tracksTrackId), track);
                this.trackCache.set(String(track.id), track);
            }

            const fullArtist = {
                ...artist,
                tracks: topTracks,
                albums,
                eps,
                singles: eps,
                compilations,
                similar: [],
            };

            this.artistCache.set(id, fullArtist);
            return fullArtist;
        })();

        this.pendingRequests.set(requestKey, request);
        try {
            return await request;
        } finally {
            this.pendingRequests.delete(requestKey);
        }
    }

    /**
     * Returns direct streaming information for a track on tracks.monochrome.st.
     * @param {string} trackIdOrRecordingId
     * @param {string} quality
     * @param {Object} options
     * @returns {Object} Stream info object
     */
    getStreamUrl(trackIdOrRecordingId, quality = 'LOSSLESS', options = {}) {
        const rawId = String(trackIdOrRecordingId || '').replace(/^tracks:(?:track:)?/, '');
        const streamUrl = `${this.baseUrl}/track/${rawId}`;

        return {
            url: withPlaybackSession(streamUrl),
            sourceUrl: streamUrl,
            provider: 'monochrome',
            quality: 'LOSSLESS',
            qualityRequested: quality,
            qualityDisplay: 'FLAC',
            codec: 'flac',
            mediaMimeType: 'audio/flac',
            playbackType: 'direct',
            lossless: true,
            rgInfo: options?.track?.rgInfo || null,
            waveform: null,
        };
    }

    /**
     * Resolves a track stream from tracks.monochrome.st.
     * If the track is native to tracks.monochrome.st, returns immediate stream URL.
     * If external, searches by title+artist/ISRC on tracks.monochrome.st and resolves the highest quality FLAC stream.
     *
     * @param {string|Object} idOrTrack
     * @param {string} quality
     * @param {Object} options
     * @returns {Promise<Object|null>} Stream info or null if unresolved
     */
    async resolveTrackStream(idOrTrack, quality = 'LOSSLESS', options = {}) {
        await ensurePlaybackSession();
        const inputTrack = options.track || (typeof idOrTrack === 'object' ? idOrTrack : null);
        const id = typeof idOrTrack === 'string' ? idOrTrack : String(inputTrack?.id || '');

        // 1. Direct match: Already a tracks.monochrome.st track
        if (inputTrack?.tracksTrackId || inputTrack?.recordingId) {
            const trackId = inputTrack.tracksTrackId || inputTrack.recordingId;
            return this.getStreamUrl(trackId, quality, { track: inputTrack });
        }

        if (id.startsWith('tracks:') || id.startsWith('mono:')) {
            const cleanId = id.replace(/^(?:tracks|mono):(?:track:)?/, '');
            return this.getStreamUrl(cleanId, quality, { track: inputTrack });
        }

        // Check if id is a 17-20 digit numeric snowflake (Rythm/Coda ID)
        if (/^\d{17,20}$/.test(id)) {
            return this.getStreamUrl(id, quality, { track: inputTrack });
        }

        // 2. Check resolution cache
        const resKey = `${inputTrack?.artist?.name || ''}::${inputTrack?.title || ''}::${inputTrack?.isrc || ''}::${id}`;
        if (this.resolutionCache.has(resKey)) {
            const cachedTrackId = this.resolutionCache.get(resKey);
            if (cachedTrackId) {
                return this.getStreamUrl(cachedTrackId, quality, { track: inputTrack });
            }
        }

        // 3. Resolve external track by metadata
        const title = inputTrack?.title;
        const artist =
            inputTrack?.artist?.name ||
            inputTrack?.artists?.[0]?.name ||
            (typeof inputTrack?.artist === 'string' ? inputTrack.artist : '');

        if (!title) return null;

        const searchQuery = `${artist} ${title}`.trim();
        if (!searchQuery) return null;

        try {
            const searchResult = await this.searchTracks(searchQuery, { limit: 6 });
            const candidates = searchResult.items || [];
            if (candidates.length === 0) {
                this.resolutionCache.set(resKey, null);
                return null;
            }

            let bestCandidate = null;
            let bestScore = 0;

            for (const candidate of candidates) {
                const score = scoreTrackCandidate(candidate, inputTrack);
                if (score > bestScore) {
                    bestScore = score;
                    bestCandidate = candidate;
                }
            }

            // Require minimum match threshold (85) or exact ISRC (200)
            if (bestCandidate && bestScore >= 85) {
                const resolvedTrackId = bestCandidate.tracksTrackId || bestCandidate.trackId;
                this.resolutionCache.set(resKey, resolvedTrackId);
                if (inputTrack) {
                    inputTrack.tracksTrackId = resolvedTrackId;
                }
                return this.getStreamUrl(resolvedTrackId, quality, { track: inputTrack || bestCandidate });
            }

            this.resolutionCache.set(resKey, null);
            return null;
        } catch (error) {
            console.warn('[TracksStreamerAPI] Failed to resolve track stream:', error);
            return null;
        }
    }

    /**
     * Clears in-memory caches.
     */
    clearCache() {
        this.searchCache.clear();
        this.trackCache.clear();
        this.releaseCache.clear();
        this.artistCache.clear();
        this.resolutionCache.clear();
        this.pendingRequests.clear();
    }
}

export const tracksStreamerAPI = new TracksStreamerAPI();
