/** Catalog search by type. */
export const catalogSearch = {
    async search(query, options = {}) {
        const cached = await this.cache.get('search_all', query);
        if (cached) return cached;

        if (!this._combinedSearchUnavailable) {
            try {
                const response = await this.fetchWithRetry(`/search/?q=${encodeURIComponent(query)}`, options);
                const data = await response.json();

                const extractSection = (key) => this.normalizeSearchResponse(data, key);

                const tracksData = extractSection('tracks');
                const artistsData = extractSection('artists');
                const albumsData = extractSection('albums');
                const playlistsData = extractSection('playlists');
                const videosData = extractSection('videos');

                const preparedTracks = tracksData.items.map((t) => this.prepareTrack(t));
                const preparedArtists = artistsData.items.map((a) => this.prepareArtist(a));

                const [enrichedTracks, enrichedArtists] = await Promise.all([
                    this.enrichTracksWithAlbumCover(preparedTracks),
                    options.enrichArtists === false
                        ? Promise.resolve(preparedArtists)
                        : this.enrichArtistsWithPicture(preparedArtists),
                ]);

                const results = {
                    tracks: {
                        ...tracksData,
                        items: enrichedTracks,
                    },
                    artists: {
                        ...artistsData,
                        items: enrichedArtists,
                    },
                    albums: {
                        ...albumsData,
                        items: albumsData.items.map((a) => this.prepareAlbum(a)),
                    },
                    playlists: playlistsData
                        ? {
                              ...playlistsData,
                              items: playlistsData.items.map((p) => this.preparePlaylist(p)),
                          }
                        : { items: [], limit: 0, offset: 0, totalNumberOfItems: 0 },
                    videos: {
                        ...videosData,
                        items: videosData.items.map((v) => this.prepareTrack(v)),
                    },
                };

                await this.cache.set('search_all', query, results);

                return results;
            } catch (error) {
                if (error.name === 'AbortError') throw error;

                this._combinedSearchUnavailable = true;

                if (import.meta.env.DEV) {
                    console.warn('[search] combined search failed, using HiFi scoped fallback', error);
                }
            }
        }

        const [tracks, videos, artists, albums, playlists] = await Promise.all([
            this.searchTracks(query, options).catch(() => ({ items: [] })),
            this.searchVideos(query, options).catch(() => ({ items: [] })),
            this.searchArtists(query, options).catch(() => ({ items: [] })),
            this.searchAlbums(query, options).catch(() => ({ items: [] })),
            this.searchPlaylists(query, options).catch(() => ({ items: [] })),
        ]);

        return {
            tracks,
            videos,
            artists,
            albums,
            playlists,
        };
    },

    searchTracks(query, options = {}) {
        return this.runTrackSearch(`/search/?s=${encodeURIComponent(query)}`, query, options);
    },

    async searchTracksByIsrc(isrc, options = {}) {
        const normalizedIsrc = String(isrc || '').trim();
        if (!normalizedIsrc) return { items: [], limit: 0, offset: 0, totalNumberOfItems: 0 };
        return this.runTrackSearch(
            `/search/?i=${encodeURIComponent(normalizedIsrc)}`,
            `isrc:${normalizedIsrc}`,
            options
        );
    },

    async runTrackSearch(path, cacheKey, options) {
        const cached = await this.cache.get('search_tracks', cacheKey);
        if (cached) return cached;

        try {
            const response = await this.fetchWithRetry(path, options);
            const normalized = this.normalizeSearchResponse(await response.json(), 'tracks');
            const preparedTracks = normalized.items.map((t) => this.prepareTrack(t));
            const result = { ...normalized, items: await this.enrichTracksWithAlbumCover(preparedTracks) };

            await this.cache.set('search_tracks', cacheKey, result);
            return result;
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            console.error('Track search failed:', path, error);
            return { items: [], limit: 0, offset: 0, totalNumberOfItems: 0 };
        }
    },

    async searchArtists(query, options = {}) {
        const cached = await this.cache.get('search_artists', query);
        if (cached) return cached;

        try {
            const response = await this.fetchWithRetry(`/search/?a=${encodeURIComponent(query)}`, options);
            const data = await response.json();
            const normalized = this.normalizeSearchResponse(data, 'artists');
            const preparedArtists = normalized.items.map((a) => this.prepareArtist(a));
            const enrichedArtists = await this.enrichArtistsWithPicture(preparedArtists);
            const result = {
                ...normalized,
                items: enrichedArtists,
            };

            await this.cache.set('search_artists', query, result);
            return result;
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            console.error('Artist search failed:', error);
            return { items: [], limit: 0, offset: 0, totalNumberOfItems: 0 };
        }
    },

    async searchAlbums(query, options = {}) {
        const cached = await this.cache.get('search_albums', query);
        if (cached) return cached;

        try {
            const response = await this.fetchWithRetry(`/search/?al=${encodeURIComponent(query)}`, options);
            const data = await response.json();
            const normalized = this.normalizeSearchResponse(data, 'albums');
            const preparedItems = normalized.items.map((a) => this.prepareAlbum(a));
            const result = {
                ...normalized,
                items: this.deduplicateAlbums(preparedItems),
            };

            await this.cache.set('search_albums', query, result);
            return result;
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            console.error('Album search failed:', error);
            return { items: [], limit: 0, offset: 0, totalNumberOfItems: 0 };
        }
    },

    async searchPlaylists(query, options = {}) {
        const cached = await this.cache.get('search_playlists', query);
        if (cached) return cached;

        try {
            const response = await this.fetchWithRetry(`/search/?p=${encodeURIComponent(query)}`, options);
            const data = await response.json();
            const normalized = this.normalizeSearchResponse(data, 'playlists');
            const result = {
                ...normalized,
                items: normalized.items.map((p) => this.preparePlaylist(p)),
            };

            await this.cache.set('search_playlists', query, result);
            return result;
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            console.error('Playlist search failed:', error);
            return { items: [], limit: 0, offset: 0, totalNumberOfItems: 0 };
        }
    },

    async searchVideos(query, options = {}) {
        const cached = await this.cache.get('search_videos', query);
        if (cached) return cached;

        try {
            const response = await this.fetchWithRetry(`/search/?v=${encodeURIComponent(query)}`, {
                ...options,
            });
            const data = await response.json();
            const normalized = this.normalizeSearchResponse(data, 'videos');
            const result = {
                ...normalized,
                items: normalized.items.map((v) => this.prepareVideo(v)),
            };

            await this.cache.set('search_videos', query, result);
            return result;
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            console.error('Video search failed:', error);
            return { items: [], limit: 0, offset: 0, totalNumberOfItems: 0 };
        }
    },
};
