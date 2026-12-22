import { db } from '../../db.js';
import { autoplaySettings, homePageSettings, contentBlockingSettings, recentActivityManager } from '../../storage.js';
import { escapeHtml } from '../../text.js';
import { createPlaceholder } from '../../trackMarkup.js';
import { syncManager } from '../../accounts/pocketbase.js';

/** Home page shelves and recommendations. */
export const homePage = {
    async renderHomePage() {
        await this.showPage('home');
        if (this.renderLock && Date.now() - this.renderLock < 20000) return;
        const lock = (this.renderLock = Date.now());
        let unlockLater = false;

        try {
            this.setupShelfControls();

            const [history, favorites, playlists] = await Promise.all([
                db.getHistory(),
                db.getFavorites('track'),
                db.getPlaylists(true),
            ]);
            const hasActivity = history.length > 0 || favorites.length > 0 || playlists.length > 0;
            document.getElementById('home-intro').hidden = hasActivity;
            document.getElementById('home-start-infinite-radio-btn').hidden = !hasActivity;
            document.querySelectorAll('#page-home [data-personal]').forEach((section) => {
                section.hidden = !hasActivity;
            });

            const renderRecommendations = (forceRefresh) => {
                const seeds = this.getSeeds();
                return Promise.allSettled([
                    this.renderHomeSongs(forceRefresh, seeds),
                    this.renderHomeAlbums(forceRefresh, seeds),
                    this.renderHomeArtists(forceRefresh, seeds),
                ]);
            };
            document.getElementById('refresh-home-btn').onclick = () => {
                void this.renderHomeNewMusic(true);
                if (hasActivity) void renderRecommendations(true);
            };

            const sections = [this.renderHomeNewMusic(), this.renderHomeEditorsPicks()];
            if (hasActivity) {
                this.renderHomeRecent();
                sections.push(renderRecommendations(false));
            }
            unlockLater = true;
            void Promise.allSettled(sections).finally(() => {
                if (this.renderLock === lock) this.renderLock = 0;
            });
        } finally {
            if (!unlockLater && this.renderLock === lock) this.renderLock = 0;
        }
    },

    async renderHomeNewMusic(forceRefresh = false) {
        const isVisible = homePageSettings.shouldShowNewMusic();
        document.getElementById('home-new-music').hidden = !isVisible;
        const list = document.getElementById('home-new-releases');
        const isLoaded = list.childElementCount > 0 && !list.querySelector('.skeleton, .placeholder-text');
        if (isVisible && (forceRefresh || !isLoaded)) await this.renderNewMusic('home');
    },

    async getSeeds() {
        try {
            const { smartRecommendations } = await import('../../smart-recommendations.js');
            if (autoplaySettings.isSmartRecsEnabled()) {
                const smartSeeds = await smartRecommendations.getSmartSeeds(50);
                if (smartSeeds.length > 0) return smartSeeds;
            }
        } catch (e) {
            console.warn('Smart seeds failed, using basic seeds:', e);
        }

        const history = await db.getHistory();
        const favorites = await db.getFavorites('track');
        const playlists = await db.getPlaylists(true);
        const playlistTracks = playlists.flatMap((p) => p.tracks || []);

        const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);

        const combined = [
            ...shuffle(playlistTracks).slice(0, 20),
            ...shuffle(favorites).slice(0, 20),
            ...shuffle(history).slice(0, 10),
        ];

        const seenIds = new Set();
        const seeds = combined.filter((t) => {
            if (seenIds.has(t.id)) return false;
            seenIds.add(t.id);
            return true;
        });

        return shuffle(seeds);
    },

    async renderHomeSongs(forceRefresh = false, providedSeeds = null) {
        const songsContainer = document.getElementById('home-recommended-songs');
        const section = songsContainer?.closest('.content-section');

        if (!homePageSettings.shouldShowRecommendedSongs()) {
            if (section) section.style.display = 'none';
            return;
        }

        if (section) section.style.display = '';

        if (songsContainer) {
            if (forceRefresh || songsContainer.children.length === 0) {
                songsContainer.innerHTML = this.createSkeletonTracks(10, true);
            } else if (!songsContainer.querySelector('.skeleton')) {
                return;
            }

            try {
                const seeds = await (providedSeeds || this.getSeeds());

                const [favorites, playlists, history] = await Promise.all([
                    db.getFavorites('track'),
                    db.getPlaylists(true),
                    db.getHistory(),
                ]);
                const knownTrackIds = new Set([
                    ...favorites.map((t) => t.id),
                    ...playlists.flatMap((p) => (p.tracks || []).map((t) => t.id)),
                    ...history.map((t) => t.id),
                ]);

                let recommendedTracks = await this.api.getRecommendedTracksForPlaylist(seeds, 20, {
                    skipCache: forceRefresh,
                    knownTrackIds: knownTrackIds,
                });

                try {
                    const { smartRecommendations } = await import('../../smart-recommendations.js');
                    if (autoplaySettings.isSmartRecsEnabled()) {
                        recommendedTracks = smartRecommendations.filterRecommendations(recommendedTracks);
                        recommendedTracks = smartRecommendations.rankRecommendations(recommendedTracks);
                    }
                } catch (e) {
                    console.warn('Smart filtering failed for home songs:', e);
                }

                const filteredTracks = await this.filterUserContent(recommendedTracks, 'track');
                this.lastRecommendedTracks = filteredTracks;

                if (filteredTracks.length > 0) {
                    await this.renderListWithTracks(songsContainer, filteredTracks, true);
                } else {
                    songsContainer.innerHTML = createPlaceholder(
                        'No Recommendations Yet. Save More Songs to Improve Them.'
                    );
                }
            } catch (e) {
                console.error(e);
                songsContainer.innerHTML = createPlaceholder('Recommendations Did Not Load. Use Refresh to Try Again.');
            }
        }
    },

    async renderHomeAlbums(forceRefresh = false, providedSeeds = null, retryCount = 0) {
        const albumsContainer = document.getElementById('home-recommended-albums');
        const section = albumsContainer?.closest('.content-section');

        if (!homePageSettings.shouldShowRecommendedAlbums()) {
            if (section) section.style.display = 'none';
            return;
        }

        if (section) section.style.display = '';

        if (albumsContainer) {
            if (forceRefresh || albumsContainer.children.length === 0) {
                albumsContainer.innerHTML = this.createSkeletonCards(5);
            } else if (!albumsContainer.querySelector('.skeleton') && !forceRefresh) {
                return;
            }

            try {
                const seeds = await (providedSeeds || this.getSeeds());
                if (seeds.length) {
                    const similarAlbums = await this.api.getRecommendedAlbumsForTracks(seeds, 16);
                    const filteredAlbums = await this.filterUserContent(similarAlbums, 'album');

                    if (filteredAlbums.length > 0) {
                        this.renderCards(albumsContainer, filteredAlbums.slice(0, 12), 'album');
                    } else if (retryCount < 2) {
                        await new Promise((resolve) => setTimeout(resolve, 1500));
                        return this.renderHomeAlbums(forceRefresh, null, retryCount + 1);
                    } else {
                        section.style.display = 'none';
                    }
                } else if (retryCount < 2) {
                    await new Promise((resolve) => setTimeout(resolve, 1500));
                    return this.renderHomeAlbums(forceRefresh, null, retryCount + 1);
                } else {
                    section.style.display = 'none';
                }
            } catch (e) {
                console.error(e);
                if (retryCount < 2) {
                    await new Promise((resolve) => setTimeout(resolve, 1500));
                    return this.renderHomeAlbums(forceRefresh, null, retryCount + 1);
                }
                albumsContainer.innerHTML = createPlaceholder(
                    'Recommendations Did Not Load. Use Refresh to Try Again.'
                );
            }
        }
    },

    async renderHomeEditorsPicks(forceRefresh = false) {
        const section = document.getElementById('home-section-editors-picks');
        const container = document.getElementById('home-editors-picks');
        section.hidden = !homePageSettings.shouldShowEditorsPicks();
        if (section.hidden) return;
        if (!forceRefresh && container.children.length > 0 && !container.querySelector('.skeleton')) return;
        container.innerHTML = this.createSkeletonCards(6);

        try {
            const source = homePageSettings.getEditorsPicksSource();
            const response = await fetch(source === 'current' ? '/editors-picks.json' : `/editors-picks-old/${source}`);
            if (!response.ok) throw new Error(`Request failed with status ${response.status}`);

            let picks = (await response.json()).filter((pick) => {
                if (pick.type === 'track') return !contentBlockingSettings.shouldHideTrack(pick);
                if (pick.type === 'album') return !contentBlockingSettings.shouldHideAlbum(pick);
                if (pick.type === 'artist') return !contentBlockingSettings.shouldHideArtist(pick);
                return true;
            });
            if (homePageSettings.shouldShuffleEditorsPicks()) {
                picks = picks.sort(() => Math.random() - 0.5);
            }

            const resolved = await Promise.all(
                picks.map((pick) =>
                    this.resolveEditorsPick(pick).catch((error) => {
                        console.warn(`Failed to load ${pick.type} ${pick.id}:`, error);
                        return null;
                    })
                )
            );
            this.renderCards(
                container,
                resolved.filter(Boolean).map((item, index) => ({ ...item, _lazy: index >= 6 })),
                (item) => item._type,
                'No Picks in This Edition.'
            );
        } catch (error) {
            console.error("Failed to load editor's picks:", error);
            container.innerHTML = createPlaceholder('Editor’s Picks Did Not Load. Reload the Page to Try Again.');
        }
    },

    // Picks carry their own metadata. Older editions hold only an ID, so those are looked up.
    async resolveEditorsPick(pick) {
        const _subtitle = pick.username ? `By ${escapeHtml(pick.username)}` : null;
        switch (pick.type) {
            case 'album': {
                const album = pick.title && pick.artist ? pick : (await this.api.getAlbum(pick.id))?.album;
                return album && { ...album, type: 'ALBUM', _type: 'album' };
            }
            case 'artist': {
                const artist = pick.name && pick.picture ? pick : await this.api.getArtist(pick.id);
                return artist && { ...artist, _type: 'artist' };
            }
            case 'track': {
                const track = pick.title && pick.album ? pick : await this.api.getTrackMetadata(pick.id);
                return track && { ...track, type: 'track', _type: 'track' };
            }
            case 'userplaylist':
                return pick.title
                    ? {
                          id: pick.id,
                          name: pick.title,
                          cover: pick.cover,
                          numberOfTracks: pick.numberOfTracks || 0,
                          _subtitle: pick.artist?.name ? escapeHtml(pick.artist.name) : _subtitle,
                          _type: 'user-playlist',
                      }
                    : null;
            case 'user-playlist': {
                const playlist = pick.name ? pick : await syncManager.getPublicPlaylist(pick.id);
                return playlist && { ...playlist, _subtitle, _type: 'user-playlist' };
            }
            default:
                return null;
        }
    },

    async renderHomeArtists(forceRefresh = false, providedSeeds = null) {
        const artistsContainer = document.getElementById('home-recommended-artists');
        const section = artistsContainer?.closest('.content-section');

        if (!homePageSettings.shouldShowRecommendedArtists()) {
            if (section) section.style.display = 'none';
            return;
        }

        if (section) section.style.display = '';

        if (artistsContainer) {
            if (forceRefresh || artistsContainer.children.length === 0) {
                artistsContainer.innerHTML = this.createSkeletonCards(12, true);
            } else if (!artistsContainer.querySelector('.skeleton')) {
                return;
            }

            try {
                const seeds = await (providedSeeds || this.getSeeds());
                const artistSeed = seeds.find((t) => (t.artist && t.artist.id) || (t.artists && t.artists.length > 0));
                const artistId = artistSeed ? artistSeed.artist?.id || artistSeed.artists?.[0]?.id : null;

                if (artistId) {
                    const similarArtists = await this.api.getSimilarArtists(artistId);
                    const filteredArtists = await this.filterUserContent(similarArtists, 'artist');

                    if (filteredArtists.length > 0) {
                        this.renderCards(artistsContainer, filteredArtists.slice(0, 12), 'artist');
                    } else {
                        section.style.display = 'none';
                    }
                } else {
                    section.style.display = 'none';
                }
            } catch (e) {
                console.error(e);
                artistsContainer.innerHTML = createPlaceholder(
                    'Recommendations Did Not Load. Use Refresh to Try Again.'
                );
            }
        }
    },

    renderHomeRecent() {
        const recents = recentActivityManager.getRecents();
        const items = [
            ...(recents.albums || []).slice(0, 4).map((item) => ({ ...item, _type: 'album' })),
            ...(recents.playlists || [])
                .slice(0, 4)
                .map((item) => ({ ...item, _type: item.isUserPlaylist ? 'user-playlist' : 'playlist' })),
            ...(recents.mixes || []).slice(0, 4).map((item) => ({ ...item, _type: 'mix' })),
        ];
        const isVisible = homePageSettings.shouldShowJumpBackIn() && items.length > 0;
        document.getElementById('home-section-recent').hidden = !isVisible;
        if (isVisible) {
            this.renderCards(document.getElementById('home-recent-mixed'), items, (item) => item._type);
        }
    },
};
