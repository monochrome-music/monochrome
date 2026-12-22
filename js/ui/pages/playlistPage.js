import { setPageMeta } from '../../pageMeta.js';
import { TRACKLIST_HEADER_HTML } from '../trackRows.js';
import { db } from '../../db.js';
import { syncManager } from '../../accounts/pocketbase.js';
import { formatDuration, calculateTotalDuration } from '../../duration.js';
import { formatCount } from '../../text.js';
import { createPlaceholder } from '../../trackMarkup.js';
import { trackDataStore } from '../../trackMetadata.js';
import { playTracks } from '../../collectionActions.js';
import { recentActivityManager, contentBlockingSettings } from '../../storage.js';
import { SVG_PLUS } from '../../icons.js';
import { showNotification } from '../../notifications.js';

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

            let controls;
            const showTracks = async () => {
                metaEl.textContent = `${formatCount(tracks.length, 'Track')} • ${formatDuration(calculateTotalDuration(tracks))}`;
                controls = await this.setupListControls('playlist-detail-tracklist', {
                    key: `playlist-${playlistId}`,
                    items: tracks,
                    noun: 'Tracks',
                    orderLabel: 'Playlist Order',
                    render: renderTracks,
                });
            };
            const renderTracks = async (shown, { isInFirstOrder, isFiltered }) => {
                // Reordering replaces the container, so look it up every time
                const container = byId('playlist-detail-tracklist');
                container.innerHTML = TRACKLIST_HEADER_HTML;
                await this.renderListWithTracks(container, shown, true, true);
                if (tracks.length === 0) {
                    container.innerHTML = createPlaceholder('This Playlist Is Empty. Use Add to Playlist on Any Song.');
                }
                // The context menu offers Remove From Playlist for rows inside a playlist you own
                if (isOwned) container.dataset.ownedPlaylistId = playlistId;
                else delete container.dataset.ownedPlaylistId;
                if (isOwned && isInFirstOrder && !isFiltered) {
                    this.enableTrackReordering(container, tracks, playlistId, syncManager);
                }
            };
            await showTracks();

            byId('play-playlist-btn').onclick = () => void playTracks(controls.shown);
            byId('shuffle-playlist-btn').onclick = () => void playTracks(controls.shown, { shuffle: true });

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
                    await showTracks();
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
};
