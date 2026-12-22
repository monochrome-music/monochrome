import {
    clearSelection,
    getSelectedTracks,
    handleTrackTouchEnd,
    handleTrackTouchMove,
    handleTrackTouchStart,
    isLongPress,
    isMultiSelectRange,
    isMultiSelectToggle,
    longPressTrackItem,
    toggleTrackSelection,
    trackSelection,
} from './trackSelection.js';
import { TYPE_LABELS, handleTrackAction } from './trackActions.js';
import { positionMenu } from '../menus.js';
import { escapeHtml, formatCount } from '../text.js';
import { trackDataStore } from '../trackMetadata.js';
import { autoplaySettings, contentBlockingSettings, downloadQualitySettings } from '../storage.js';
import { showNotification } from '../notifications.js';
import { downloadTrackWithMetadata } from '../downloads.js';
import { saveTracksToFavorites } from '../favorites.js';
import { openPlaylistPicker } from '../playlistDialogs.js';
import { navigate } from '../navigation.js';
import { db } from '../db.js';
import { SVG_LEFT_ARROW, SVG_USER } from '../icons.js';
import { partyManager } from '../listening-party.js';
import { Player } from '../player.js';

// Clicks, context menus, and shortcuts on track lists.

/** Menu entries that work without the online catalog. */
const LOCAL_ACTIONS = new Set([
    'play-next',
    'add-to-queue',
    'shuffle-play-card',
    'go-to-artist',
    'go-to-album',
    'track-info',
]);

/** Shows the menu entries that apply to the item, with labels that match its current state. */
async function updateContextMenu(contextMenu, item) {
    const request = contextMenu._request;
    const type = contextMenu._contextType || 'track';
    const id = type === 'playlist' ? item.uuid : item.id;
    const isTrack = type === 'track' || type === 'video';
    const isOwnPlaylist = type === 'user-playlist' && Boolean(await db.getPlaylist(id));
    const albumId = type === 'album' ? item.id : item.album?.id;
    const artistId = type === 'artist' ? item.id : item.artist?.id || item.artists?.[0]?.id;
    const artists = Array.isArray(item.artists) ? item.artists : item.artist ? [item.artist] : [];
    const albumType = item.album?.type?.toUpperCase();
    const albumTrackCount = item.album?.numberOfTracks;
    const albumLabel =
        albumType === 'SINGLE' || albumTrackCount === 1
            ? 'Single'
            : albumType === 'EP' || (albumTrackCount && albumTrackCount <= 6)
              ? 'EP'
              : 'Album';

    const isVisible = {
        'play-next': !item.isUnavailable,
        'add-to-queue': !item.isUnavailable,
        'start-infinite-radio': !item.isUnavailable,
        download: !item.isUnavailable,
        'start-mix': Boolean(item.mixes?.TRACK_MIX),
        // Track rows already carry a like button on wide screens.
        'toggle-like': !isTrack || window.matchMedia('(max-width: 768px)').matches,
        'go-to-artist': artists.length > 0,
        'go-to-album': Boolean(item.album?.id),
        'copy-link-at-time':
            isTrack && Player.instance.currentTrack?.id === item.id && Player.instance.activeElement.currentTime >= 1,
        'open-original-url': Boolean(item.isTracker || item.trackerInfo?.sourceUrl),
        'request-song': Boolean(partyManager.currentParty),
        'remove-from-playlist': Boolean(contextMenu._contextPlaylistId),
        'edit-user-playlist': isOwnPlaylist,
        'export-user-playlist': isOwnPlaylist,
        'delete-user-playlist': isOwnPlaylist,
    };
    const isFavorite = type !== 'user-playlist' && (await db.isFavorite(type, id));
    const labels = {
        'toggle-like': isFavorite ? 'Remove From Library' : 'Save to Library',
        'toggle-pin': (await db.isPinned(id)) ? 'Unpin From Sidebar' : 'Pin to Sidebar',
        'go-to-artist': artists.length > 1 ? 'Go to Artists' : 'Go to Artist',
        'go-to-album': `Go to ${albumLabel}`,
        'block-track': contentBlockingSettings.isTrackBlocked(item.id) ? 'Unblock Track' : 'Block Track',
        'block-album': albumId && contentBlockingSettings.isAlbumBlocked(albumId) ? 'Unblock Album' : 'Block Album',
        'block-artist':
            artistId && contentBlockingSettings.isArtistBlocked(artistId) ? 'Unblock Artist' : 'Block Artist',
    };
    if (contextMenu._request !== request) return;

    let pendingSeparator = null;
    let hasVisibleEntry = false;
    contextMenu.querySelectorAll('li').forEach((entry) => {
        if (entry.classList.contains('separator')) {
            entry.style.display = 'none';
            if (hasVisibleEntry) pendingSeparator = entry;
            return;
        }
        const { action, typeFilter } = entry.dataset;
        const isShown =
            (!typeFilter || typeFilter.split(',').includes(type)) &&
            isVisible[action] !== false &&
            (!item.isLocal || LOCAL_ACTIONS.has(action));
        entry.style.display = isShown ? '' : 'none';
        if (labels[action]) entry.querySelector('.menu-label').textContent = labels[action];
        if (action === 'go-to-artist') entry.dataset.hasMultipleArtists = String(artists.length > 1);
        if (!isShown) return;
        hasVisibleEntry = true;
        if (pendingSeparator) pendingSeparator.style.display = '';
        pendingSeparator = null;
    });
}

/**
 * Opens the shared context menu for an item.
 *
 * @param {HTMLElement} contextMenu
 * @param {object} item
 * @param {string} type Item type, as used in the menu's type filters
 * @param {{ x: number, y: number, anchorRect?: DOMRect|null, href?: string|null, source?: Element|null, trigger?: HTMLElement|null }} placement
 *   `source` is the row or card the menu was opened from.
 */
export async function openContextMenu(
    contextMenu,
    item,
    type,
    { x, y, anchorRect = null, href = null, source = null, trigger = null }
) {
    closeContextMenu(contextMenu);
    const request = Symbol();
    contextMenu._request = request;
    contextMenu._trigger = trigger;
    contextMenu._restore = trigger || document.activeElement;
    contextMenu._contextTrack = item;
    contextMenu._contextType = type;
    contextMenu._contextHref = href;
    contextMenu._contextPlaylistId = source?.closest('[data-owned-playlist-id]')?.dataset.ownedPlaylistId || null;
    contextMenu._selectedTracks = getSelectedTracks();
    await updateContextMenu(contextMenu, item);
    if (contextMenu._request !== request || (trigger && !trigger.isConnected)) return;
    positionMenu(contextMenu, x, y, anchorRect, () => closeContextMenu(contextMenu, true));
    trigger?.setAttribute('aria-expanded', 'true');
}

function closeContextMenu(contextMenu, restoreFocus = false) {
    const trigger = contextMenu._trigger;
    trigger?.setAttribute('aria-expanded', 'false');
    if (restoreFocus && contextMenu._restore?.isConnected) contextMenu._restore.focus({ preventScroll: true });
    contextMenu._trigger = null;
    contextMenu._restore = null;
    contextMenu._request = null;
    if (contextMenu._originalHTML) contextMenu.innerHTML = contextMenu._originalHTML;
    contextMenu._originalHTML = null;
    contextMenu._contextType = null;
    contextMenu._selectedTracks = [];
    contextMenu.style.display = 'none';
}

export function initializeTrackInteractions(player, api, mainContent, contextMenu, lyricsManager, ui, scrobbler) {
    mainContent.addEventListener('touchstart', handleTrackTouchStart, { passive: true });
    mainContent.addEventListener('touchmove', handleTrackTouchMove, { passive: true });
    mainContent.addEventListener('touchend', handleTrackTouchEnd, { passive: true });
    mainContent.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowDown' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const button = event.target.closest('[aria-controls="context-menu"][aria-haspopup="menu"]');
        if (!button) return;
        event.preventDefault();
        button.click();
    });

    mainContent.addEventListener('click', async (e) => {
        const actionBtn = e.target.closest('.track-action-btn, .like-btn, .play-btn');
        if (actionBtn && actionBtn.dataset.action) {
            e.preventDefault(); // Prevent card navigation
            e.stopPropagation();
            const itemElement = actionBtn.closest('.track-item, .card');
            const action = actionBtn.dataset.action;
            const type = actionBtn.dataset.type || 'track';

            let item = itemElement ? trackDataStore.get(itemElement) : trackDataStore.get(actionBtn);

            // If no item from element (e.g. header buttons), try to get from hash
            if (!item && action === 'toggle-like') {
                const id = window.location.pathname.split('/')[2];
                if (id) {
                    try {
                        if (type === 'album') {
                            const data = await api.getAlbum(id);
                            item = data.album;
                        } else if (type === 'artist') {
                            item = await api.getArtist(id);
                        } else if (type === 'playlist') {
                            const data = await api.getPlaylist(id);
                            item = data.playlist;
                        } else if (type === 'mix') {
                            const data = await api.getMix(id);
                            item = data.mix;
                        } else if (type === 'track') {
                            const data = await api.getTrack(id);
                            item = data.track;
                        }
                    } catch (err) {
                        console.error(err);
                    }
                }
            }

            if (item) {
                await handleTrackAction(action, item, player, api, lyricsManager, type, ui, scrobbler);
            }
            return;
        }

        const menuBtn = e.target.closest('[data-action="card-menu"], .track-menu-btn');
        if (menuBtn) {
            e.preventDefault();
            e.stopPropagation();
            const container = menuBtn.closest('.card, .track-item');
            const { id, type } = menuBtn.dataset;
            const item = trackDataStore.get(container) ||
                trackDataStore.get(menuBtn) || {
                    id,
                    uuid: id,
                    title: container?.querySelector('.card-title a')?.textContent,
                };
            if (contextMenu.style.display === 'block' && contextMenu._contextTrack === item) {
                closeContextMenu(contextMenu, true);
                return;
            }
            const anchorRect = menuBtn.getBoundingClientRect();
            await openContextMenu(contextMenu, item, type || container?.dataset.type || 'track', {
                x: anchorRect.left,
                y: anchorRect.bottom + 4,
                anchorRect,
                href: container?.dataset.href,
                source: container,
                trigger: menuBtn,
            });
            return;
        }

        const checkbox = e.target.closest('.track-checkbox');
        if (checkbox) {
            e.stopPropagation();
            const trackItem = checkbox.closest('.track-item');
            if (trackItem) {
                toggleTrackSelection(trackItem, isMultiSelectToggle(e), isMultiSelectRange(e));
            }
            return;
        }

        const trackItem = e.target.closest('.track-item');
        if (trackItem && trackItem.classList.contains('unavailable')) {
            return;
        }
        if (isLongPress && longPressTrackItem === trackItem) {
            return;
        }
        if (
            trackItem &&
            !trackItem.classList.contains('blocked') &&
            !trackItem.dataset.queueIndex &&
            (!e.target.closest('a, button') || e.target.closest('.track-play-btn'))
        ) {
            const clickedTrackId = trackItem.dataset.trackId;
            const isSearch = window.location.pathname.startsWith('/search/');

            if (isMultiSelectToggle(e) || (trackSelection.isSelecting && e.target.closest('.track-play-btn'))) {
                e.preventDefault();
                toggleTrackSelection(trackItem, true, isMultiSelectRange(e));
                return;
            }

            if (isMultiSelectRange(e) && trackSelection.isSelecting) {
                e.preventDefault();
                toggleTrackSelection(trackItem, false, true);
                return;
            }

            if (trackSelection.isSelecting) {
                return;
            }

            if (isSearch) {
                const clickedTrack = trackDataStore.get(trackItem);
                if (clickedTrack) {
                    if (trackItem.dataset.type === 'video') {
                        player.playVideo(clickedTrack);
                    } else {
                        player.setQueue([clickedTrack], 0);
                        document.getElementById('shuffle-btn').classList.remove('active');
                        player.playTrackFromQueue();

                        const fetchRecs = autoplaySettings.isSmartRecsEnabled()
                            ? (async () => {
                                  const { smartRecommendations } = await import('../smart-recommendations.js');
                                  const recs = await api.getRecommendedTracksForPlaylist([clickedTrack], 20);
                                  if (recs && recs.length > 0) {
                                      const filtered = smartRecommendations.filterRecommendations(recs);
                                      const ranked = smartRecommendations.rankRecommendations(filtered);
                                      return ranked;
                                  }
                                  return [];
                              })()
                            : api.getRecommendedTracksForPlaylist([clickedTrack], 20);

                        fetchRecs
                            .then((recs) => {
                                if (String(player.currentTrack?.id) !== String(clickedTrack.id)) return;
                                if (recs && recs.length > 0) {
                                    player.addToQueue(recs);
                                }
                            })
                            .catch((error) => console.warn('Failed to load search result recommendations:', error));
                    }
                }
            } else {
                const parentList = trackItem.closest('.track-list');
                const allTrackElements = Array.from(parentList.querySelectorAll('.track-item'));
                const trackList = allTrackElements
                    .map((el) => trackDataStore.get(el))
                    .filter((track) => track && !track.isUnavailable);

                if (trackList.length > 0) {
                    const startIndex = trackList.findIndex((t) => t.id == clickedTrackId);

                    player.setQueue(trackList, startIndex);

                    if (ui.currentPage === 'artist' && ui.currentArtistId) {
                        player.setArtistPopularTracksContext(ui.currentArtistId, trackList, trackList.length, true);
                    }

                    document.getElementById('shuffle-btn').classList.remove('active');
                    player.playTrackFromQueue();
                }
            }
        }

        const card = e.target.closest('.card');
        if (card) {
            const href = card.dataset.href;
            if (href) {
                // Allow native links inside card to work if any exist
                if (e.target.closest('a')) return;

                e.preventDefault();
                if (/^https?:\/\//.test(href)) {
                    window.open(href, '_blank', 'noopener');
                } else {
                    navigate(href);
                }
            }
        }
    });

    mainContent.addEventListener('contextmenu', async (e) => {
        const trackItem = e.target.closest('.track-item');
        const card = e.target.closest('.card');
        const item = trackDataStore.get(trackItem || card);
        if (!item) return;

        const routeType = card?.dataset.href?.split('/')[1]?.replace('userplaylist', 'user-playlist');
        const type = trackItem ? item.type || 'track' : routeType;
        if (!TYPE_LABELS[type]) return;

        e.preventDefault();
        const anchorRect = e.clientX === 0 && e.clientY === 0 ? e.target.getBoundingClientRect() : null;
        await openContextMenu(contextMenu, item, type, {
            x: anchorRect?.left ?? e.clientX,
            y: anchorRect?.bottom ?? e.clientY,
            anchorRect,
            href: card?.dataset.href,
            source: trackItem,
        });
    });

    document.querySelector('.now-playing-bar')?.addEventListener('contextmenu', async (e) => {
        const track = player.currentTrack;
        if (!track || !e.target.closest('.track-info')) return;
        e.preventDefault();
        e.stopPropagation();
        await openContextMenu(contextMenu, track, track.type || 'track', { x: e.clientX, y: e.clientY });
    });

    document.addEventListener('click', async (e) => {
        if (contextMenu._request) closeContextMenu(contextMenu);

        if (
            trackSelection.isSelecting &&
            !e.target.closest('.track-item') &&
            !e.target.closest('.selection-bar') &&
            !e.target.closest('.track-checkbox')
        ) {
            clearSelection();
        }
    });

    document.addEventListener('keydown', (e) => {
        if (!e.defaultPrevented && e.key === 'Escape' && trackSelection.isSelecting) {
            clearSelection();
        }
    });

    contextMenu.addEventListener('click', async (e) => {
        e.stopPropagation();
        const target = e.target.closest('[data-action]');
        if (!target) return;

        const action = target.dataset.action;
        const track = contextMenu._contextTrack;
        const type = contextMenu._contextType || 'track';

        if (action === 'go-to-artists' || (action === 'go-to-artist' && target.dataset.hasMultipleArtists === 'true')) {
            const artists = Array.isArray(track.artists) ? track.artists : track.artist ? [track.artist] : [];
            if (artists.length > 1) {
                // Save original HTML if not already saved
                if (!contextMenu._originalHTML) {
                    contextMenu._originalHTML = contextMenu.innerHTML;
                }

                contextMenu.innerHTML = `<ul role="presentation">
                    <li role="menuitem" tabindex="-1" data-action="back-to-main-menu" class="menu-back">${SVG_LEFT_ARROW(18)} Back</li>
                    ${artists
                        .map(
                            (artist) =>
                                `<li role="menuitem" tabindex="-1" data-action="go-to-artist" data-artist-id="${escapeHtml(String(artist.id))}">${SVG_USER(18)} ${escapeHtml(artist.name || 'Unknown Artist')}</li>`
                        )
                        .join('')}
                </ul>`;
                contextMenu.querySelector('[role="menuitem"]')?.focus();
                return;
            }
        }

        if (action === 'back-to-main-menu') {
            contextMenu.innerHTML = contextMenu._originalHTML;
            contextMenu._originalHTML = null;
            await updateContextMenu(contextMenu, track);
            contextMenu.querySelector('[data-action="go-to-artist"]')?.focus();
            return;
        }

        const selectedTracks = contextMenu._selectedTracks || [];
        closeContextMenu(contextMenu, true);
        if (action && track) {
            const isMultiSelect = selectedTracks.length > 1;

            if (isMultiSelect) {
                // Handle multi-select actions
                switch (action) {
                    case 'play-next':
                        selectedTracks.forEach((t) => {
                            player.addNextToQueue(t);
                        });
                        if (window.renderQueueFunction) await window.renderQueueFunction();
                        showNotification(`Playing Next: ${formatCount(selectedTracks.length, 'Track')}`);
                        clearSelection();
                        break;
                    case 'add-to-queue':
                        player.addToQueue(selectedTracks);
                        if (window.renderQueueFunction) await window.renderQueueFunction();
                        showNotification(`Added ${formatCount(selectedTracks.length, 'Track')} to Queue`);
                        clearSelection();
                        break;
                    case 'toggle-like':
                        await saveTracksToFavorites(selectedTracks);
                        showNotification(`Saved ${formatCount(selectedTracks.length, 'Track')} to Library`);
                        clearSelection();
                        break;
                    case 'add-to-playlist':
                        await openPlaylistPicker(selectedTracks);
                        clearSelection();
                        break;
                    case 'download':
                        showNotification(`Downloading ${formatCount(selectedTracks.length, 'Track')}`);
                        clearSelection();
                        for (const track of selectedTracks) {
                            await downloadTrackWithMetadata(
                                track,
                                downloadQualitySettings.getQuality(),
                                api,
                                lyricsManager
                            );
                        }
                        break;
                    default:
                        clearSelection();
                        break;
                }
            } else {
                await handleTrackAction(action, track, player, api, lyricsManager, type, ui, scrobbler, target.dataset);
            }
        }
    });

    // Now playing bar interactions
    const nowPlayingLikeBtn = document.getElementById('now-playing-like-btn');
    if (nowPlayingLikeBtn) {
        nowPlayingLikeBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (player.currentTrack) {
                await handleTrackAction(
                    'toggle-like',
                    player.currentTrack,
                    player,
                    api,
                    lyricsManager,
                    player.currentTrack.type || 'track',
                    ui,
                    scrobbler
                );
            }
        });
    }

    const nowPlayingAddPlaylistBtn = document.getElementById('now-playing-add-playlist-btn');
    if (nowPlayingAddPlaylistBtn) {
        nowPlayingAddPlaylistBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (player.currentTrack) {
                await handleTrackAction(
                    'add-to-playlist',
                    player.currentTrack,
                    player,
                    api,
                    lyricsManager,
                    player.currentTrack.type || 'track',
                    ui,
                    scrobbler
                );
            }
        });
    }
}
