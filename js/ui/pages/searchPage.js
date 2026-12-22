import { localLibrary } from '../../localLibrary.js';
import { contentBlockingSettings } from '../../storage.js';
import { escapeHtml } from '../../text.js';
import { createPlaceholder } from '../../trackMarkup.js';
import { FALLBACK_GENRES } from './genrePage.js';
import { SVG_CLOCK, SVG_CLOSE, SVG_SEARCH } from '../../icons.js';

/** Search results, tabs, suggestions, and history. */
export const searchPage = {
    setupSearchClearButton(inputElement, clearBtnSelector = '.search-clear-btn') {
        if (!inputElement) return;

        const clearBtn = inputElement.parentElement?.querySelector(clearBtnSelector);
        if (!clearBtn) return;

        // Remove old listener if exists
        const oldListener = clearBtn._clearListener;
        if (oldListener) clearBtn.removeEventListener('click', oldListener);

        const oldToggle = inputElement._searchClearToggleListener;
        if (oldToggle) inputElement.removeEventListener('input', oldToggle);

        const toggleVisibility = () => {
            clearBtn.style.display = inputElement.value.trim() ? 'flex' : 'none';
        };

        const clearListener = () => {
            inputElement.value = '';
            inputElement.dispatchEvent(new Event('input'));
            inputElement.focus();
        };

        inputElement._searchClearToggleListener = toggleVisibility;
        inputElement.addEventListener('input', toggleVisibility);
        clearBtn._clearListener = clearListener;
        clearBtn.addEventListener('click', clearListener);
    },

    async renderSearchPage(query) {
        await this.showPage('search');
        this.hideListControls(document.getElementById('page-search'));
        const browseView = document.getElementById('search-browse-view');
        const resultsView = document.getElementById('search-results-view');
        const cleanQuery = (query || '').trim();

        if (!cleanQuery) {
            if (browseView) browseView.style.display = 'block';
            if (resultsView) resultsView.style.display = 'none';
            await this.renderSearchBrowseView();
            return;
        }

        if (browseView) browseView.style.display = 'none';
        if (resultsView) resultsView.style.display = 'block';
        document.getElementById('search-results-title').textContent = `Results for “${cleanQuery}”`;

        const tracksContainer = document.getElementById('search-tracks-container');
        const artistsContainer = document.getElementById('search-artists-container');
        const albumsContainer = document.getElementById('search-albums-container');
        const playlistsContainer = document.getElementById('search-playlists-container');
        const podcastsContainer = document.getElementById('search-podcasts-container');
        const videosContainer = document.getElementById('search-videos-container');

        tracksContainer.innerHTML = this.createSkeletonTracks(8, true);
        artistsContainer.innerHTML = this.createSkeletonCards(6, true);
        albumsContainer.innerHTML = this.createSkeletonCards(6, false);
        playlistsContainer.innerHTML = this.createSkeletonCards(6, false);
        podcastsContainer.innerHTML = this.createSkeletonCards(6);
        videosContainer.innerHTML = this.createSkeletonCards(6);

        if (this.searchAbortController) {
            this.searchAbortController.abort();
        }
        this.searchAbortController = new AbortController();
        const signal = this.searchAbortController.signal;

        this.setupSearchTabsLazyLoad();
        await this._renderLocalMatches(cleanQuery);

        try {
            const provider = this.api.getCurrentProvider();
            const results = await this.api.search(query, { signal, provider, enrichArtists: false });

            let finalTracks = (results.tracks && results.tracks.items) || [];
            let finalVideos = (results.videos && results.videos.items) || [];
            let finalArtists = (results.artists && results.artists.items) || [];
            let finalAlbums = (results.albums && results.albums.items) || [];
            let finalPlaylists = (results.playlists && results.playlists.items) || [];

            if (finalArtists.length === 0 && finalTracks.length > 0) {
                const artistMap = new Map();
                finalTracks.forEach((track) => {
                    if (track.artist && !artistMap.has(track.artist.id)) {
                        artistMap.set(track.artist.id, track.artist);
                    }
                    if (track.artists) {
                        track.artists.forEach((artist) => {
                            if (!artistMap.has(artist.id)) {
                                artistMap.set(artist.id, artist);
                            }
                        });
                    }
                });
                finalArtists = Array.from(artistMap.values());
            }

            if (finalAlbums.length === 0 && finalTracks.length > 0) {
                const albumMap = new Map();
                finalTracks.forEach((track) => {
                    if (track.album && !albumMap.has(track.album.id)) {
                        albumMap.set(track.album.id, track.album);
                    }
                });
                finalAlbums = Array.from(albumMap.values());
            }

            finalTracks = contentBlockingSettings.filterTracks(finalTracks);
            finalVideos = contentBlockingSettings.filterTracks(finalVideos);
            finalAlbums = contentBlockingSettings.filterAlbums(finalAlbums);

            this._searchState = {
                query,
                tracks: finalTracks,
                videos: finalVideos,
                artists: finalArtists,
                albums: finalAlbums,
                playlists: finalPlaylists,
                artistsEnriched: false,
                rendered: {},
            };

            const activeTab = document.querySelector('#page-search .search-tab.active')?.dataset.tab || 'tracks';
            await this.renderSearchTab(activeTab);
        } catch (error) {
            if (error.name === 'AbortError') return;
            console.error('Search failed:', error);
            const errorMsg = createPlaceholder('Search Did Not Load. Check Your Connection and Try Again.');
            tracksContainer.innerHTML = errorMsg;
            artistsContainer.innerHTML = errorMsg;
            albumsContainer.innerHTML = errorMsg;
            playlistsContainer.innerHTML = errorMsg;
            podcastsContainer.innerHTML = errorMsg;
            videosContainer.innerHTML = errorMsg;
        }
    },

    // Songs on this device are known at once, so they do not wait for the catalog
    async _renderLocalMatches(query) {
        const matches = contentBlockingSettings.filterTracks(localLibrary.search(query).tracks).slice(0, 5);
        document.getElementById('search-local-section').hidden = matches.length === 0;
        await this.renderListWithTracks(document.getElementById('search-local-container'), matches, true);
    },

    async renderSearchBrowseView() {
        const grid = document.getElementById('search-browse-genres-grid');
        const renderTiles = (genres) => {
            grid.innerHTML = genres
                .map((genre) => `<a class="tile" href="/genre/${genre.id}">${escapeHtml(genre.name)}</a>`)
                .join('');
        };
        if (grid.childElementCount === 0) renderTiles(FALLBACK_GENRES);
        renderTiles(await this.getGenres());
    },

    setupSearchTabsLazyLoad() {
        const page = document.getElementById('page-search');
        if (!page || page.dataset.lazyBound) return;
        page.dataset.lazyBound = 'true';
        page.querySelectorAll('.search-tab').forEach((tab) => {
            tab.addEventListener('click', () => {
                void this.renderSearchTab(tab.dataset.tab);
            });
        });
    },

    async renderSearchTab(tabName) {
        const state = this._searchState;
        if (!state || state.rendered[tabName]) return;
        state.rendered[tabName] = true;

        const tabs = {
            tracks: { containerId: 'search-tracks-container', render: () => this._renderSearchTracks(state) },
            albums: {
                containerId: 'search-albums-container',
                render: () => this._renderSearchCards(state.albums, 'album', 'No Albums Found.'),
            },
            artists: { containerId: 'search-artists-container', render: () => this._renderSearchArtists(state) },
            playlists: {
                containerId: 'search-playlists-container',
                render: () => this._renderSearchCards(state.playlists, 'playlist', 'No Playlists Found.'),
            },
            videos: {
                containerId: 'search-videos-container',
                render: () => this._renderSearchCards(state.videos, 'video', 'No Videos Found.'),
            },
            podcasts: {
                containerId: 'search-podcasts-container',
                render: () => this.renderPodcastSearchResults(state.query),
            },
        };

        try {
            await tabs[tabName].render();
        } catch (error) {
            if (error.name === 'AbortError') return;
            console.error(`Search tab "${tabName}" failed:`, error);
            document.getElementById(tabs[tabName].containerId).innerHTML = createPlaceholder(
                'Search Did Not Load. Check Your Connection and Try Again.'
            );
        }
    },

    async _renderSearchTracks(state) {
        const tracksContainer = document.getElementById('search-tracks-container');
        if (state.tracks.length) {
            await this.setupListControls('search-tracks-container', {
                key: 'search-tracks',
                items: state.tracks,
                noun: 'Songs',
                orderLabel: 'Best Match',
                render: (shown) => this.renderListWithTracks(tracksContainer, shown, true),
            });
        } else {
            tracksContainer.innerHTML = createPlaceholder('No Songs Found. Check the Spelling or Try Fewer Words.');
        }
    },

    async _renderSearchArtists(state) {
        if (
            !state.artistsEnriched &&
            state.artists.length &&
            !state.artists.some((artist) => artist.provider === 'tracks')
        ) {
            try {
                state.artists = await this.api.catalogAPI.enrichArtistsWithPicture(state.artists);
            } catch (e) {
                console.warn('Artist enrichment failed:', e);
            }
            state.artistsEnriched = true;
        }
        await this._renderSearchCards(state.artists, 'artist', 'No Artists Found.');
    },

    renderSearchHistory() {
        const historyEl = document.getElementById('search-history');
        if (!historyEl) return;
        const history = JSON.parse(localStorage.getItem('search-history') || '[]');
        if (history.length === 0) {
            historyEl.style.display = 'none';
            return;
        }
        historyEl.innerHTML =
            history
                .map(
                    (query) => `
            <div class="search-history-item" data-query="${escapeHtml(query)}">
                <button type="button" class="search-history-query">
                    ${SVG_CLOCK(18)}
                    <span class="query-text">${escapeHtml(query)}</span>
                </button>
                <button type="button" class="btn-icon delete-history-btn" aria-label="Remove From History" data-tooltip="Remove From History">
                    ${SVG_CLOSE(18)}
                </button>
            </div>
        `
                )
                .join('') +
            `
            <button type="button" class="btn-text search-history-clear" id="clear-search-history">Clear Search History</button>
        `;
        historyEl.style.display = 'block';

        historyEl.querySelectorAll('.search-history-item').forEach((item) => {
            item.addEventListener('click', (e) => {
                if (e.target.closest('.delete-history-btn')) {
                    e.stopPropagation();
                    this.removeFromSearchHistory(item.dataset.query);
                    return;
                }
                const query = item.dataset.query;
                const searchInput = document.getElementById('search-input');
                if (searchInput) {
                    searchInput.value = query;
                    searchInput.dispatchEvent(new Event('input'));
                    historyEl.style.display = 'none';
                }
            });
        });

        const clearBtn = document.getElementById('clear-search-history');
        if (clearBtn) {
            clearBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                localStorage.removeItem('search-history');
                this.renderSearchHistory();
            });
        }
    },

    renderSearchSuggestions(suggestions, onSelect) {
        const historyEl = document.getElementById('search-history');
        if (!historyEl) return;
        if (suggestions.length === 0) {
            historyEl.style.display = 'none';
            return;
        }

        historyEl.innerHTML = suggestions
            .map(
                (suggestion, index) => `
                <div class="search-history-item search-suggestion-item" role="option"
                     data-suggestion-index="${index}">
                    ${
                        suggestion.kind === 'song'
                            ? `<img crossorigin="anonymous" src="${escapeHtml(suggestion.image)}" alt="" class="search-suggestion-cover">`
                            : SVG_SEARCH(16)
                    }
                    <span class="query-text">
                        <span class="search-suggestion-title">${escapeHtml(suggestion.displayTerm)}</span>
                        ${
                            suggestion.kind === 'song'
                                ? `<span class="search-suggestion-subtitle">${escapeHtml(suggestion.subtitle)}${suggestion.lyricSnippet ? ` · Lyrics: “${escapeHtml(suggestion.lyricSnippet)}”` : ''}</span>`
                                : ''
                        }
                    </span>
                </div>
            `
            )
            .join('');
        historyEl.style.display = 'block';

        historyEl.querySelectorAll('.search-suggestion-item').forEach((item) => {
            item.addEventListener('mousedown', (event) => event.preventDefault());
            item.addEventListener('click', () => onSelect(suggestions[Number(item.dataset.suggestionIndex)]));
        });
    },

    removeFromSearchHistory(query) {
        let history = [];
        try {
            history = JSON.parse(localStorage.getItem('search-history') || '[]');
        } catch {
            history = [];
        }
        history = history.filter((q) => q !== query);
        try {
            localStorage.setItem('search-history', JSON.stringify(history));
        } catch {
            /* ignore quota/parse failures */
        }
        this.renderSearchHistory();
    },

    addToSearchHistory(query) {
        if (!query || query.trim().length === 0) return;
        let history = [];
        try {
            history = JSON.parse(localStorage.getItem('search-history') || '[]');
        } catch {
            history = [];
        }
        history = history.filter((q) => q !== query);
        history.unshift(query);
        history = history.slice(0, 10);
        try {
            localStorage.setItem('search-history', JSON.stringify(history));
        } catch {
            /* ignore quota failures */
        }
    },
};
