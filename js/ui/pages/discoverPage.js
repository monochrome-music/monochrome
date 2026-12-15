import { escapeHtml, trackDataStore } from '../../utils.js';
import { SVG_HEART, SVG_MENU, SVG_MUSIC, SVG_PLAY, SVG_RESET } from '../../icons.js';

// Shown until the live genre list arrives, or when it cannot be loaded
export const FALLBACK_GENRES = [
    { id: 132, name: 'Pop' },
    { id: 116, name: 'Hip-Hop' },
    { id: 152, name: 'Rock' },
    { id: 113, name: 'Dance' },
    { id: 165, name: 'R&B' },
    { id: 85, name: 'Alternative' },
    { id: 106, name: 'Electronic' },
    { id: 129, name: 'Jazz' },
    { id: 98, name: 'Classical' },
];

/** Discover page, its genres, and its spotlight. */
export const discoverPage = {
    async getGenres() {
        const timeout = new Promise((resolve) => setTimeout(() => resolve([]), 5000));
        const genres = await Promise.race([this.api.deezerRecs.genres().catch(() => []), timeout]);
        // Deezer lists an "All" genre first, which the page already offers
        const usable = (Array.isArray(genres) ? genres : []).filter((genre) => Number(genre.id) !== 0);
        return (usable.length ? usable : FALLBACK_GENRES).slice(0, 16);
    },

    async renderDiscoverPage(genreId = 0) {
        await this.showPage('discover');
        const chips = document.getElementById('discover-genre-pills');
        const spotlight = document.getElementById('discover-spotlight');
        const feed = document.getElementById('discover-feed-sections');
        const activeGenre = Number(genreId) || 0;

        const renderChips = (genres) => {
            chips.innerHTML = [{ id: 0, name: 'All' }, ...genres]
                .map(({ id, name }) => {
                    const isActive = Number(id) === activeGenre;
                    return `<button type="button" class="filter-chip ${isActive ? 'active' : ''}" data-discover-genre="${id}" aria-pressed="${isActive}">${SVG_MUSIC(14, { 'aria-hidden': 'true' })}<span>${escapeHtml(name)}</span></button>`;
                })
                .join('');
            chips.querySelectorAll('[data-discover-genre]').forEach((chip) => {
                chip.addEventListener('click', () => void this.renderDiscoverPage(Number(chip.dataset.discoverGenre)));
            });
        };

        // Ignore a slow response once the listener has moved to another genre or page
        const request = (this.discoverRequest = Symbol('discover'));
        const isStale = () => this.discoverRequest !== request;

        if (chips.childElementCount === 0) renderChips(FALLBACK_GENRES);
        chips.querySelectorAll('[data-discover-genre]').forEach((chip) => {
            const isActive = Number(chip.dataset.discoverGenre) === activeGenre;
            chip.classList.toggle('active', isActive);
            chip.setAttribute('aria-pressed', String(isActive));
        });
        spotlight.innerHTML = '';
        feed.innerHTML = `<div class="card-grid">${this.createSkeletonCards(12)}</div>`;

        this.getGenres()
            .then((genres) => {
                if (!isStale()) renderChips(genres);
            })
            .catch(console.error);

        try {
            const { newAlbums = [], albums = [], tracks = [] } = await this.api.deezerRecs.explore(activeGenre);
            if (isStale()) return;

            const [featured, ...releases] = newAlbums.length ? newAlbums : albums;
            feed.innerHTML = '';
            if (!featured && tracks.length === 0) throw new Error('The catalogue returned no releases.');
            if (featured) this.renderDiscoverSpotlight(featured);

            const sections = [
                ['New Releases', newAlbums.length ? releases : [], 'album'],
                ['Trending Songs', tracks, 'track'],
                ['Trending Albums', newAlbums.length ? albums : releases, 'album'],
            ];
            for (const [title, items, type] of sections) {
                if (items.length) await this.renderDiscoverSection(feed, title, items, type);
            }
            this.setupShelfControls(feed);
        } catch (error) {
            if (isStale()) return;
            console.error('Failed to load the Discover page:', error);
            feed.innerHTML = `
                <div class="empty-state">
                    <h2 class="empty-state-title">New Music Did Not Load</h2>
                    <p class="empty-state-text">Check Your Connection, Then Try Again.</p>
                    <button type="button" class="btn-primary">${SVG_RESET(16, { 'aria-hidden': 'true' })}<span>Try Again</span></button>
                </div>
            `;
            feed.querySelector('button').addEventListener('click', () => void this.renderDiscoverPage(activeGenre));
        }
    },

    renderDiscoverSpotlight(album) {
        const container = document.getElementById('discover-spotlight');
        const artistName =
            typeof album.artist === 'string'
                ? album.artist
                : album.artist?.name || album.artists?.map((artist) => artist.name).join(', ') || '';
        const year = new Date(album.releaseDate || NaN).getFullYear();

        container.innerHTML = `
            <article class="spotlight card" data-album-id="${album.id}" data-href="/album/${album.id}">
                ${this.getCoverHTML(album.cover, '', 'spotlight-cover', 'eager')}
                <div class="spotlight-info">
                    <h2 class="spotlight-title"><a href="/album/${album.id}">${escapeHtml(album.title)}</a></h2>
                    <p class="spotlight-meta">${[escapeHtml(artistName), year || ''].filter(Boolean).join(' • ')}</p>
                    <div class="spotlight-actions">
                        <button type="button" class="btn-primary play-btn" data-action="play-card" data-type="album">
                            ${SVG_PLAY(18)}<span>Play</span>
                        </button>
                        <button type="button" class="btn-icon like-btn" data-action="toggle-like" data-type="album" aria-label="Save to Library" data-tooltip="Save to Library">${SVG_HEART(20, { 'aria-hidden': 'true' })}</button>
                        <button type="button" class="btn-icon" data-action="card-menu" data-type="album" aria-label="More Options" aria-haspopup="menu" aria-expanded="false" aria-controls="context-menu" data-tooltip="More Options">
                            ${SVG_MENU(20)}
                        </button>
                    </div>
                </div>
            </article>
        `;
        trackDataStore.set(container.firstElementChild, album);
        this.updateLikeState(container, 'album', album.id).catch(console.error);
    },

    async renderDiscoverSection(container, title, items, type) {
        const section = document.createElement('section');
        section.className = 'content-section';
        const listId = `discover-${title.toLowerCase().replaceAll(' ', '-')}`;
        section.innerHTML = `
            <div class="section-header">
                <h2 class="section-title">${title}</h2>
                ${type === 'track' ? '' : `<div class="shelf-controls" data-shelf-controls="${listId}"></div>`}
            </div>
            <div id="${listId}" class="${type === 'track' ? 'track-list' : 'card-shelf'}"></div>
        `;
        container.appendChild(section);

        const list = section.lastElementChild;
        if (type === 'track') await this.renderListWithTracks(list, items, true);
        else this.renderCards(list, items, type);
    },
};
