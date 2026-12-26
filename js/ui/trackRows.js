import { localLibrary } from '../localLibrary.js';
import { getItemKey } from '../listSort.js';
import { formatKeyLong, formatKeyShort } from '../musicalKey.js';
import { soundData } from '../soundData.js';
import { contentBlockingSettings } from '../storage.js';
import { SVG_VIDEO, SVG_CHECKBOX, SVG_MENU } from '../icons.js';
import { coverQueryAttr } from '../covers.js';
import { formatTime } from '../duration.js';
import { escapeHtml } from '../text.js';
import { createQualityBadgeHTML, getTrackSubtitleHTML } from '../trackMarkup.js';
import { hasExplicitContent, getTrackTitle, trackDataStore } from '../trackMetadata.js';
import { db } from '../db.js';

const getHeaderHTML = ({ hasSound } = {}) => `
    <div class="track-list-header${hasSound ? ' has-sound' : ''}" aria-hidden="true">
        <span class="track-list-header-index">#</span>
        <span class="track-list-header-title">Title</span>
        ${hasSound ? '<span>BPM</span><span>Key</span>' : ''}
        <span class="track-list-header-duration">Duration</span>
    </div>
`;

export const TRACKLIST_HEADER_HTML = getHeaderHTML();

/** The tempo and key cells. */
function getSoundHTML(track) {
    const key = getItemKey(track);
    const bpm = Math.round(track.bpm) || null;
    const cell = (className, value, tooltip) =>
        `<div class="${className}"${value ? ` data-tooltip="${tooltip}"` : ''}>${value || ''}</div>`;
    return (
        cell('track-item-bpm', bpm, `${bpm} Beats per Minute`) +
        cell('track-item-key', key && formatKeyShort(key), key && formatKeyLong(key))
    );
}

/**
 * Track rows, their list, and the filter field above it.
 * `context.artist` is the artist whose page the rows are on, and `context.showAlbum` adds the album in their place.
 */
export const trackRows = {
    createTrackItemHTML(
        track,
        index,
        showCover = false,
        hasMultipleDiscs = false,
        useTrackNumber = false,
        context = {}
    ) {
        if (contentBlockingSettings?.isHardcodedBlockedTrack(track)) return '';
        const isUnavailable = track.isUnavailable;
        const isBlocked = contentBlockingSettings?.shouldHideTrack(track);
        const isVideo = track.type === 'video';

        const trackImageHTML = showCover
            ? this.getCoverHTML(
                  isVideo ? null : track.image || track.cover || track.album?.cover,
                  '',
                  'track-item-cover',
                  'lazy',
                  null,
                  'album',
                  isVideo ? this.api.getVideoCoverUrl(track.imageId) : null
              )
            : '';

        let displayIndex;
        if (hasMultipleDiscs && !showCover) {
            const discNum = track.volumeNumber ?? track.discNumber ?? 1;
            displayIndex = `${discNum}-${track.trackNumber}`;
        } else if (useTrackNumber && track.trackNumber) {
            displayIndex = track.trackNumber;
        } else {
            displayIndex = index + 1;
        }

        const videoIcon = isVideo
            ? `<span class="video-item-icon" data-tooltip="Music Video">${SVG_VIDEO(14)}</span>`
            : '';
        const trackNumberHTML = `<div class="track-number">${showCover ? trackImageHTML : displayIndex}</div>`;
        const explicitBadge = hasExplicitContent(track) ? this.createExplicitBadge() : '';
        const qualityBadge = createQualityBadgeHTML(track, { hasPlainLossless: false });
        const trackTitle = getTrackTitle(track);
        const escapedTitle = escapeHtml(trackTitle);
        const checkboxHTML = isUnavailable
            ? ''
            : `<button type="button" class="btn-icon track-checkbox" aria-label="Select ${escapedTitle}" aria-pressed="false" data-tooltip="Select Track">${SVG_CHECKBOX(18)}</button>`;
        const playHTML =
            isUnavailable || isBlocked
                ? `<span class="track-title">${escapedTitle}</span>`
                : `<button type="button" class="track-title track-play-btn" aria-label="Play ${escapedTitle}">${escapedTitle}</button>`;
        const isCurrentTrack = this.player?.currentTrack?.id === track.id;

        const lyricSnippetHTML = track.lyricSnippet
            ? `<div class="track-lyric-snippet">Lyrics: “${escapeHtml(track.lyricSnippet)}”</div>`
            : '';

        const actionsHTML = isUnavailable
            ? ''
            : `<button class="btn-icon track-menu-btn" type="button" aria-label="More Options" aria-haspopup="menu" aria-expanded="false" aria-controls="context-menu" data-tooltip="More Options">${SVG_MENU(20)}</button>`;

        const blockedTitle = isBlocked
            ? `data-tooltip="${contentBlockingSettings.isTrackBlocked(track.id) ? 'You Blocked This Track' : contentBlockingSettings.isArtistBlocked(track.artist?.id) ? 'You Blocked This Artist' : 'You Blocked This Album'}"`
            : '';

        const isTracker = track.isTracker || String(track.id).startsWith('tracker-');
        const likeHTML =
            isUnavailable || isBlocked || track.isLocal || isTracker || track.isPodcast
                ? ''
                : `<button type="button" class="btn-icon like-btn" data-action="toggle-like" data-type="${isVideo ? 'video' : 'track'}" aria-label="Save to Library" data-tooltip="Save to Library">${this.createHeartIcon(false)}</button>`;

        const classList = [
            'track-item',
            isVideo ? 'video-track-item' : '',
            isCurrentTrack ? 'playing' : '',
            isUnavailable ? 'unavailable' : '',
            isBlocked ? 'blocked' : '',
        ]
            .filter(Boolean)
            .join(' ')
            .concat(context.hasSound ? ' has-sound' : '');

        return `
            <div class="${classList}"
                 data-track-id="${track.id}"
                 data-track-index="${index}"
                 ${isVideo ? 'data-type="video"' : 'data-type="track"'}
                 ${track.isLocal ? 'data-is-local="true"' : ''}${coverQueryAttr(track)}
                 ${isUnavailable ? 'data-tooltip="This Track Is Unavailable"' : ''}
                 ${blockedTitle}>
                ${checkboxHTML}
                ${trackNumberHTML}
                <div class="track-item-info">
                    <div class="track-item-details">
                        <div class="title">
                            ${videoIcon}
                            ${playHTML}
                            ${explicitBadge}
                            ${qualityBadge}
                        </div>
                        <div class="artist">${getTrackSubtitleHTML(track, context)}</div>
                        ${lyricSnippetHTML}
                    </div>
                </div>
                ${context.hasSound ? getSoundHTML(track) : ''}
                <div class="track-item-duration">${!isUnavailable && !isBlocked && track.duration ? formatTime(track.duration) : '--:--'}</div>
                <div class="track-item-actions">
                    ${likeHTML}
                    ${actionsHTML}
                </div>
            </div>
        `;
    },

    createSkeletonTrack(showCover = false) {
        return `
            <div class="skeleton-track">
                ${showCover ? '<div class="skeleton skeleton-track-cover"></div>' : '<div class="skeleton skeleton-track-number"></div>'}
                <div class="skeleton-track-info">
                    <div class="skeleton-track-details">
                        <div class="skeleton skeleton-track-title"></div>
                        <div class="skeleton skeleton-track-artist"></div>
                    </div>
                </div>
                <div class="skeleton skeleton-track-duration"></div>
                <div class="skeleton skeleton-track-actions"></div>
            </div>
        `;
    },

    createSkeletonTracks(count = 5, showCover = false) {
        return Array(count)
            .fill(0)
            .map(() => this.createSkeletonTrack(showCover))
            .join('');
    },

    async renderListWithTracks(container, tracks, showCover, append = false, useTrackNumber = false, context = {}) {
        // Saved lists can hold tracks from this device, whose artwork address changes with every visit
        tracks = tracks.map((track) => localLibrary.refresh(track));
        const fragment = document.createDocumentFragment();
        const tempDiv = document.createElement('div');

        context = {
            ...context,
            hasSound: tracks.some((track) => track.bpm || track.key || soundData.isPending(track)),
        };
        const header = append && container.querySelector(':scope > .track-list-header');
        if (header) header.outerHTML = getHeaderHTML(context);

        // Check if there are multiple discs in the tracks array
        const hasMultipleDiscs = tracks.some((t) => (t.volumeNumber || t.discNumber || 1) > 1);

        // createTrackItemHTML returns '' for hardcoded-blocked items, so keep the
        // rows and their tracks paired instead of indexing by list position.
        const renderedTracks = [];
        tempDiv.innerHTML = tracks
            .map((track, i) => {
                const html = this.createTrackItemHTML(track, i, showCover, hasMultipleDiscs, useTrackNumber, context);
                if (html) renderedTracks.push(track);
                return html;
            })
            .join('');

        // Bind data to elements using the same pairing used during rendering,
        // otherwise a skipped row would shift every later row onto another track.
        Array.from(tempDiv.children).forEach((element, index) => {
            const track = renderedTracks[index];
            if (element && track) {
                trackDataStore.set(element, track);
                // Async update for like button
                this.updateLikeState(element, track.type || 'track', track.id).catch(console.error);
            }
        });

        while (tempDiv.firstChild) {
            fragment.appendChild(tempDiv.firstChild);
        }

        if (!append) container.innerHTML = '';
        container.appendChild(fragment);
    },

    /** Fills in the tempo and key of a song once they are known. */
    updateTrackSound(track) {
        document.querySelectorAll(`.track-item[data-track-id="${CSS.escape(track.id)}"]`).forEach((row) => {
            Object.assign(trackDataStore.get(row) || {}, track);
            const bpm = row.querySelector('.track-item-bpm');
            if (!bpm) return;
            row.querySelector('.track-item-key').remove();
            bpm.outerHTML = getSoundHTML(track);
        });
    },

    async filterUserContent(items, type) {
        if (!items || items.length === 0) return [];

        // First filter out blocked content
        if (type === 'track') {
            await this.api.enrichTracksWithReleaseInfo(items).catch(() => {});
            items = contentBlockingSettings.filterTracks(items);
        } else if (type === 'album') {
            await this.api.enrichAlbumsWithReleaseInfo(items).catch(() => {});
            items = contentBlockingSettings.filterAlbums(items);
        } else if (type === 'artist') {
            items = contentBlockingSettings.filterArtists(items);
        }

        const favorites = await db.getFavorites(type);
        const favoriteIds = new Set(favorites.map((i) => i.id));

        const likedTracks = await db.getFavorites('track');
        const playlists = await db.getPlaylists(true);

        const userTracksMap = new Map();
        likedTracks.forEach((t) => userTracksMap.set(t.id, t));
        playlists.forEach((p) => {
            if (p.tracks) p.tracks.forEach((t) => userTracksMap.set(t.id, t));
        });

        if (type === 'track') {
            return items.filter((item) => !userTracksMap.has(item.id));
        }

        if (type === 'album') {
            const albumTrackCounts = new Map();
            for (const track of userTracksMap.values()) {
                if (track.album && track.album.id) {
                    const aid = track.album.id;
                    albumTrackCounts.set(aid, (albumTrackCounts.get(aid) || 0) + 1);
                }
            }

            return items.filter((item) => {
                if (favoriteIds.has(item.id)) return false;

                const userCount = albumTrackCounts.get(item.id) || 0;
                const total = item.numberOfTracks;

                if (total && total > 0) {
                    if (userCount / total > 0.5) return false;
                }

                return true;
            });
        }

        return items.filter((item) => !favoriteIds.has(item.id));
    },

    enableTrackReordering(container, tracks, playlistId, syncManager) {
        // Clone to remove old listeners
        const newContainer = container.cloneNode(true);
        if (container.parentNode) {
            container.parentNode.replaceChild(newContainer, container);
        }
        container = newContainer;

        let draggedElement = null;
        let draggedIndex = -1;
        let trackItems = Array.from(container.querySelectorAll('.track-item'));

        trackItems.forEach((item, index) => {
            // Re-bind data to cloned elements. Use the source list index baked
            // into the row, because skipped (blocked) rows shift DOM positions.
            const sourceIndex = Number.parseInt(item.dataset.trackIndex, 10);
            const sourceTrack = Number.isNaN(sourceIndex) ? tracks[index] : tracks[sourceIndex];
            if (sourceTrack) {
                trackDataStore.set(item, sourceTrack);
            }
            item.draggable = true;
            item.dataset.index = index;
        });

        const dragStart = (e) => {
            draggedElement = e.target.closest('.track-item');
            if (!draggedElement) return;

            draggedIndex = parseInt(draggedElement.dataset.index);
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', draggedIndex);
            draggedElement.classList.add('dragging');
        };

        const dragEnd = () => {
            if (draggedElement) {
                draggedElement.classList.remove('dragging');
                draggedElement = null;
            }
        };

        const dragOver = (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';

            if (!draggedElement) return;

            const afterElement = getDragAfterElement(container, e.clientY);
            if (afterElement === draggedElement) return;

            if (afterElement) {
                container.insertBefore(draggedElement, afterElement);
            } else {
                container.appendChild(draggedElement);
            }
        };

        const drop = async (e) => {
            e.preventDefault();

            if (!draggedElement) return;

            try {
                // Get new order from DOM using stable source indices, so rows
                // skipped as blocked do not shift the mapping.
                const newTrackItems = Array.from(container.querySelectorAll('.track-item'));
                const usedIndices = new Set();
                const newTracks = newTrackItems.map((item) => {
                    const sourceIndex = Number.parseInt(item.dataset.trackIndex, 10);
                    usedIndices.add(sourceIndex);
                    return tracks[sourceIndex];
                });

                // Keep tracks that were not rendered (blocked) instead of
                // silently dropping them from the playlist.
                tracks.forEach((track, index) => {
                    if (!usedIndices.has(index)) newTracks.push(track);
                });

                newTrackItems.forEach((item, index) => {
                    item.dataset.index = index;
                    item.dataset.trackIndex = index;
                });

                tracks.splice(0, tracks.length, ...newTracks);

                // Save to DB
                const updatedPlaylist = await db.updatePlaylistTracks(playlistId, newTracks);
                syncManager.syncUserPlaylist(updatedPlaylist, 'update');

                draggedElement = null;
                draggedIndex = -1;
            } catch (error) {
                console.error('Error updating playlist tracks:', error);
                if (draggedElement) {
                    draggedElement.classList.remove('dragging');
                    draggedElement = null;
                }
                draggedIndex = -1;
            }
        };

        container.addEventListener('dragstart', dragStart);
        container.addEventListener('dragend', dragEnd);
        container.addEventListener('dragover', dragOver);
        container.addEventListener('drop', drop);

        // Cache function to avoid recreating
        function getDragAfterElement(container, y) {
            const draggableElements = [...container.querySelectorAll('.track-item:not(.dragging)')];

            return draggableElements.reduce(
                (closest, child) => {
                    const box = child.getBoundingClientRect();
                    const offset = y - box.top - box.height / 2;
                    if (offset < 0 && offset > closest.offset) {
                        return { offset: offset, element: child };
                    } else {
                        return closest;
                    }
                },
                { offset: Number.NEGATIVE_INFINITY }
            ).element;
        }
    },
};
