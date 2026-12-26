import { setPageMeta } from '../../pageMeta.js';
import { createPlaceholder } from '../../trackMarkup.js';
import { SVG_RESET } from '../../icons.js';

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

/** New and trending music. Home shows it for every genre, and each genre tile in Search opens its own page. */
export const genrePage = {
    async getGenres() {
        const timeout = new Promise((resolve) => setTimeout(() => resolve([]), 5000));
        const genres = await Promise.race([this.api.deezerRecs.genres().catch(() => []), timeout]);
        // Deezer lists an "All" genre first, which Home already covers
        const usable = (Array.isArray(genres) ? genres : []).filter((genre) => Number(genre.id) !== 0);
        return (usable.length ? usable : FALLBACK_GENRES).slice(0, 16);
    },

    async renderGenrePage(genreId) {
        const id = Number(genreId);
        if (!Number.isInteger(id) || id <= 0) {
            await this.renderNotFoundPage();
            return;
        }
        await this.showPage('genre');
        const title = document.getElementById('genre-title');
        const setTitle = (genres) => {
            const name = genres.find((genre) => Number(genre.id) === id)?.name;
            if (name && this.currentGenreId === id) {
                title.textContent = name;
                setPageMeta({
                    title: `${name} Music`,
                    description: `New releases, trending songs, and trending albums in ${name}.`,
                });
            }
            return Boolean(name);
        };
        this.currentGenreId = id;
        title.textContent = 'Genre';
        if (!setTitle(FALLBACK_GENRES)) this.getGenres().then(setTitle).catch(console.error);
        await this.renderNewMusic('genre', id);
    },

    // Fills the three "<prefix>-new-releases", "-trending-songs" and "-trending-albums" lists
    async renderNewMusic(prefix, genreId = 0) {
        const lists = ['new-releases', 'trending-songs', 'trending-albums'].map((name) =>
            document.getElementById(`${prefix}-${name}`)
        );
        const [releaseList, songList, albumList] = lists;
        const showSection = (list, isVisible) => {
            list.closest('.content-section').hidden = !isVisible;
        };
        // Ignore a slow response once the listener has moved to another genre
        const request = (this.newMusicRequest = Symbol('new-music'));
        const isStale = () => this.newMusicRequest !== request;

        lists.forEach((list) => showSection(list, true));
        releaseList.innerHTML = this.createSkeletonCards(6);
        songList.innerHTML = this.createSkeletonTracks(6, true);
        albumList.innerHTML = this.createSkeletonCards(6);

        try {
            const { newAlbums = [], albums = [], tracks = [] } = await this.api.deezerRecs.explore(genreId);
            if (isStale()) return;
            if (!newAlbums.length && !albums.length && !tracks.length) {
                throw new Error('The catalogue returned no releases.');
            }
            const releaseIds = new Set(newAlbums.map((album) => String(album.id)));
            const trending = albums.filter((album) => !releaseIds.has(String(album.id)));

            this.renderCards(releaseList, newAlbums, 'album');
            this.renderCards(albumList, trending, 'album');
            await this.renderListWithTracks(songList, tracks.slice(0, 12), true);
            showSection(releaseList, newAlbums.length > 0);
            showSection(songList, tracks.length > 0);
            showSection(albumList, trending.length > 0);
        } catch (error) {
            if (isStale()) return;
            console.error('Failed to load new music:', error);
            showSection(songList, false);
            showSection(albumList, false);
            releaseList.innerHTML = `
                ${createPlaceholder('New Music Did Not Load. Check Your Connection, Then Try Again.')}
                <button type="button" class="btn-secondary">${SVG_RESET(16, { 'aria-hidden': 'true' })}<span>Try Again</span></button>
            `;
            releaseList
                .querySelector('button')
                .addEventListener('click', () => void this.renderNewMusic(prefix, genreId));
        }
        this.setupShelfControls(document.getElementById(`page-${prefix}`));
    },
};
