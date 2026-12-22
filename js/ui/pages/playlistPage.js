import { setPageMeta } from '../../pageMeta.js';
import { TRACKLIST_HEADER_HTML } from '../trackRows.js';
import { db } from '../../db.js';
import { syncManager } from '../../accounts/pocketbase.js';
import {
    formatCount,
    formatDuration,
    calculateTotalDuration,
    createPlaceholder,
    trackDataStore,
    positionMenu,
} from '../../utils.js';
import { playTracks } from '../../collectionActions.js';
import { recentActivityManager, contentBlockingSettings } from '../../storage.js';
import { SVG_PLUS } from '../../icons.js';
import { showNotification } from '../../notifications.js';

function sortTracks(tracks, sortType) {
    if (sortType === 'custom') return [...tracks];
    const sorted = [...tracks];
    switch (sortType) {
        case 'added-newest':
            return sorted.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
        case 'added-oldest':
            return sorted.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
        case 'title':
            return sorted.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
        case 'artist':
            return sorted.sort((a, b) => {
                const artistA = a.artist?.name || a.artists?.[0]?.name || '';
                const artistB = b.artist?.name || b.artists?.[0]?.name || '';
                return artistA.localeCompare(artistB);
            });
        case 'album':
            return sorted.sort((a, b) => {
                const albumA = a.album?.title || '';
                const albumB = b.album?.title || '';
                const albumCompare = albumA.localeCompare(albumB);
                if (albumCompare !== 0) return albumCompare;
                const trackNumA = a.trackNumber || a.position || 0;
                const trackNumB = b.trackNumber || b.position || 0;
                return trackNumA - trackNumB;
            });
        default:
            return sorted;
    }
}

/** Playlist page with sorting and recommendations. */
export const playlistPage = {
    async renderPlaylistPage(playlistId, source = null, _provider = null) {
        await this.showPage('playlist');

        const byId = (id) => document.getElementById(id);
        const imageEl = byId('playlist-detail-image');
        const collageEl = byId('playlist-detail-collage');
        const titleEl = byId('playlist-detail-title');
        const metaEl = byId('playlist-detail-meta');
        const descEl = byId('playlist-detail-description');

        byId('track-list-search-input').value = '';
        byId('playlist-section-recommended').style.display = 'none';
        collageEl.style.display = 'none';
        imageEl.style.display = '';
        this.showDetailSkeleton(imageEl, titleEl, [metaEl, descEl]);
        byId('playlist-detail-tracklist').innerHTML = `${TRACKLIST_HEADER_HTML}${this.createSkeletonTracks(10, true)}`;

        try {
            // Playlists made here use UUIDs and live in the local database, or on the account server when public
            const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(playlistId);
            let playlist = null;
            let isOwned = false;
            if (source === 'user' || (!source && isUUID)) {
                playlist = await db.getPlaylist(playlistId);
                isOwned = Boolean(playlist);
                playlist ||= await syncManager.getPublicPlaylist(playlistId).catch((error) => {
                    console.warn('Failed to check public playlists:', error);
                    return null;
                });
                if (!playlist && source === 'user') throw new Error('Playlist not found, or not public.');
            }
            const isUserPlaylist = Boolean(playlist);
            let tracks = playlist?.tracks || [];
            if (!isUserPlaylist) ({ playlist, tracks } = await this.api.getPlaylist(playlistId));

            const name = playlist.name || playlist.title;
            const covers = [...new Set(tracks.map((track) => track.album?.cover).filter(Boolean))].slice(0, 4);
            const apiCover = playlist.squareImage || playlist.image;

            if (isUserPlaylist && !playlist.cover && covers.length > 0) {
                imageEl.style.display = 'none';
                collageEl.style.display = '';
                collageEl.innerHTML = Array.from(
                    { length: 4 },
                    (_, index) =>
                        `<img crossorigin="anonymous" referrerpolicy="no-referrer" src="${this.api.getCoverUrl(covers[index % covers.length])}" alt="">`
                ).join('');
                this.resetVibrantColor();
            } else {
                imageEl.src =
                    (isUserPlaylist ? playlist.cover : apiCover && this.api.getCoverUrl(apiCover, '1080')) ||
                    '/images/cover_placeholder.svg';
                await this.extractAndApplyColor(
                    isUserPlaylist ? playlist.cover : apiCover && this.api.getCoverUrl(apiCover, '160')
                );
            }

            titleEl.textContent = name;
            descEl.textContent = playlist.description || '';

            const sortKey = `playlist-sort-${playlistId}`;
            let currentSort = localStorage.getItem(sortKey) || 'custom';
            let currentTracks = [];

            const renderTracks = async () => {
                currentTracks = sortTracks(tracks, currentSort);
                metaEl.textContent = `${formatCount(tracks.length, 'Track')} • ${formatDuration(calculateTotalDuration(tracks))}`;
                // Reordering replaces the container, so look it up every time
                const container = byId('playlist-detail-tracklist');
                container.innerHTML = TRACKLIST_HEADER_HTML;
                await this.renderListWithTracks(container, currentTracks, true, true);
                if (currentTracks.length === 0) {
                    container.innerHTML = createPlaceholder('This Playlist Is Empty. Use Add to Playlist on Any Song.');
                }
                // The context menu offers Remove From Playlist for rows inside a playlist you own
                if (isOwned) container.dataset.ownedPlaylistId = playlistId;
                else delete container.dataset.ownedPlaylistId;
                if (isOwned && currentSort === 'custom') {
                    this.enableTrackReordering(container, currentTracks, playlistId, syncManager);
                }
            };
            await renderTracks();
            this.setupTracklistSearch();

            byId('play-playlist-btn').onclick = () => void playTracks(currentTracks);
            byId('shuffle-playlist-btn').onclick = () => void playTracks(currentTracks, { shuffle: true });
            byId('sort-playlist-btn').onclick = (event) => {
                event.stopPropagation();
                this.openSortMenu(event.currentTarget, tracks, currentSort, async (sortType) => {
                    currentSort = sortType;
                    localStorage.setItem(sortKey, sortType);
                    await renderTracks();
                });
            };

            const likeBtn = byId('like-playlist-btn');
            if (isUserPlaylist) likeBtn.style.display = 'none';
            else await this.setHeaderLike('like-playlist-btn', 'playlist', playlist);
            this.setHeaderMenu('playlist-menu-btn', isUserPlaylist ? 'user-playlist' : 'playlist', playlist);

            if (isOwned) {
                const addTrack = async (track) => {
                    await db.addTrackToPlaylist(playlistId, track);
                    const updated = await db.getPlaylist(playlistId);
                    await syncManager.syncUserPlaylist(updated, 'update');
                    tracks = updated.tracks;
                    await renderTracks();
                };
                byId('refresh-recommended-songs-btn').onclick = async (event) => {
                    const button = event.currentTarget;
                    button.disabled = true;
                    await this.loadRecommendedSongsForPlaylist(tracks, addTrack, true);
                    button.disabled = false;
                };
                void this.loadRecommendedSongsForPlaylist(tracks, addTrack);
            }

            recentActivityManager.addPlaylist(
                isUserPlaylist
                    ? {
                          id: playlist.id || playlist.uuid,
                          uuid: playlist.uuid || playlist.id,
                          name,
                          title: name,
                          cover: playlist.cover,
                          images: covers,
                          numberOfTracks: tracks.length,
                          isUserPlaylist: true,
                      }
                    : playlist
            );
            setPageMeta({
                title: name,
                description: `Listen to the playlist ${name} on Monochrome.`,
                type: 'music.playlist',
            });
        } catch (error) {
            this.showDetailError('Playlist', error, titleEl, [metaEl, descEl], byId('playlist-detail-tracklist'));
        }
    },

    async loadRecommendedSongsForPlaylist(tracks, addTrack, forceRefresh = false) {
        const section = document.getElementById('playlist-section-recommended');
        const container = document.getElementById('playlist-detail-recommended');
        if (forceRefresh) container.innerHTML = this.createSkeletonTracks(5, true);

        try {
            const recommended = contentBlockingSettings.filterTracks(
                await this.api.getRecommendedTracksForPlaylist(tracks, 20, { refresh: forceRefresh })
            );
            section.style.display = recommended.length ? '' : 'none';
            await this.renderListWithTracks(container, recommended, true);

            container.querySelectorAll('.track-item').forEach((row) => {
                const addBtn = document.createElement('button');
                addBtn.type = 'button';
                addBtn.className = 'btn-icon add-to-this-playlist-btn';
                addBtn.dataset.tooltip = 'Add to This Playlist';
                addBtn.setAttribute('aria-label', 'Add to This Playlist');
                addBtn.innerHTML = SVG_PLUS(20);
                addBtn.addEventListener('click', async (event) => {
                    event.stopPropagation();
                    const track = trackDataStore.get(row);
                    try {
                        await addTrack(track);
                        row.remove();
                        showNotification(`Added ${track.title} to the Playlist`);
                    } catch (error) {
                        console.error('Failed to add the track to the playlist:', error);
                        showNotification('Could Not Add the Song. Try Again.', 'error');
                    }
                });
                row.querySelector('.track-item-actions').prepend(addBtn);
            });
        } catch (error) {
            console.error('Failed to load recommended songs:', error);
            section.style.display = 'none';
        }
    },

    openSortMenu(button, tracks, currentSort, onSort) {
        const menu = document.getElementById('sort-menu');
        const hasAddedDate = tracks.some((track) => track.addedAt);
        menu.querySelectorAll('li').forEach((option) => {
            option.hidden = option.classList.contains('requires-added-date') && !hasAddedDate;
            option.classList.toggle('active', option.dataset.sort === currentSort);
        });

        const rect = button.getBoundingClientRect();
        positionMenu(menu, rect.left, rect.bottom + 4, rect);

        const close = () => {
            menu.style.display = 'none';
        };
        menu.onclick = (event) => {
            const option = event.target.closest('li[data-sort]');
            if (option) void onSort(option.dataset.sort);
        };
        setTimeout(() => document.addEventListener('click', close, { once: true }), 0);
    },
};
