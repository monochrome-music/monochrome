import { formatQualityBadgeText } from '../audioQuality.js';
import { formatTime } from '../duration.js';
import { copyText, getShareUrl } from '../sharing.js';
import { escapeHtml, formatCount } from '../text.js';
import { createPlaceholder } from '../trackMarkup.js';
import { getTrackArtists } from '../trackMetadata.js';
import { sanitizeHttpUrl } from '../security.js';
import {
    contentBlockingSettings,
    downloadQualitySettings,
    lastFMStorage,
    libreFmSettings,
    listenBrainzSettings,
    sonosphereSettings,
} from '../storage.js';
import { showNotification } from '../notifications.js';
import { downloadAlbum, downloadPlaylist, downloadTrackWithMetadata } from '../downloads.js';
import { createModal } from '../modal.js';
import { playTracks } from '../collectionActions.js';
import { openPlaylistEditor, openPlaylistPicker } from '../playlistDialogs.js';
import { showExportPlaylistMenu } from '../playlistExport.js';
import { navigate } from '../router.js';
import { db } from '../db.js';
import { syncManager } from '../accounts/pocketbase.js';
import { partyManager } from '../listening-party.js';
import { showConfirmDialog } from '../ui/components/index.js';
import { UIRenderer } from '../ui.js';

// What every track, album, playlist, and artist action does.

export const TYPE_LABELS = {
    track: 'Track',
    video: 'Video',
    album: 'Album',
    playlist: 'Playlist',
    'user-playlist': 'Playlist',
    mix: 'Mix',
    artist: 'Artist',
};

const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '');

/** Opens a dialog that lists the known metadata of a track. Rows without a value are left out. */
function showTrackInfo(track) {
    const tracker = track.isTracker ? track.trackerInfo || {} : null;
    const rows = [
        ['Artist', getTrackArtists(track)],
        ['Album', track.album?.title],
        ['Album Artist', track.album?.artist?.name],
        ['Project', tracker?.project],
        ['Era', tracker?.era],
        ['Timeline', tracker?.timeline],
        ['Category', tracker?.category],
        ['Duration', formatTime(track.duration)],
        ['Release Date', formatDate(tracker?.releaseDate || track.album?.releaseDate || track.streamStartDate)],
        ['Recording Date', formatDate(tracker?.recordingDate)],
        ['Leak Date', formatDate(tracker?.leakedDate)],
        ['Added to Tracker', formatDate(tracker?.addedDate)],
        ['Track Number', tracker?.trackNumber || track.trackNumber],
        ['Disc Number', track.discNumber],
        ['Version', track.version],
        ['Explicit', track.explicit ? 'Yes' : ''],
        ['Quality', formatQualityBadgeText(track.playbackQualityInfo || track, null, track.audioQuality)],
        ['Bitrate', track.bitrate ? `${track.bitrate} kbps` : ''],
        ['Composers', track.composers?.map((composer) => composer.name).join(', ')],
        ...(track.credits || []).map((credit) => [credit.type, credit.name]),
        ['Description', tracker?.description],
        ['Notes', tracker?.notes],
        ['Track ID', track.id],
        ['Album ID', track.album?.id],
    ].filter(([, value]) => value !== undefined && value !== null && value !== '');

    createModal({
        title: track.title,
        content: `<dl class="info-list">${rows
            .map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(String(value))}</dd>`)
            .join('')}</dl>`,
    });
}

export async function handleTrackAction(
    action,
    item,
    player,
    api,
    lyricsManager,
    type = 'track',
    ui = null,
    scrobbler = null,
    extraData = null
) {
    if (!item) return;

    // Actions not allowed for unavailable tracks
    const forbiddenForUnavailable = [
        'add-to-queue',
        'play-next',
        'track-mix',
        'download',
        'start-radio',
        'start-infinite-radio',
    ];
    if (item.isUnavailable && forbiddenForUnavailable.includes(action)) {
        showNotification('This Track Is Not Available.');
        return;
    }

    if (action === 'request-song') {
        if (partyManager.currentParty) {
            await partyManager.requestSong(item);
        } else {
            showNotification('Join a Listening Party to Request Songs.');
        }
        return;
    }

    if (action === 'start-radio' || action === 'start-infinite-radio') {
        let tracks = [];
        if (type === 'track') {
            tracks = [item];
        } else if (item.tracks) {
            tracks = item.tracks;
        } else if (type === 'album') {
            const data = await api.getAlbum(item.id);
            tracks = data.tracks;
        } else if (type === 'playlist') {
            const data = await api.getPlaylist(item.uuid);
            tracks = data.tracks;
        } else if (type === 'user-playlist') {
            const playlist = await db.getPlaylist(item.id);
            tracks = playlist ? playlist.tracks : [];
        }

        if (tracks.length > 0) {
            player.setQueue(tracks, 0);
            player.playAtIndex(0);
            player.enableRadio(tracks);
            showNotification(`Started Radio From ${item.title || item.name}`);
        } else {
            showNotification('Radio Needs at Least One Track to Start.');
        }
        return;
    }

    // Collection Actions (Album, Playlist, Mix)
    const isCollection = ['album', 'playlist', 'user-playlist', 'mix'].includes(type);
    const collectionActions = ['play-card', 'shuffle-play-card', 'add-to-queue', 'play-next', 'download'];

    if (isCollection && collectionActions.includes(action)) {
        try {
            // Check if album/artist is blocked
            if (type === 'album' && contentBlockingSettings.shouldHideAlbum(item)) {
                showNotification('You Blocked This Album. Unblock It to Play It.');
                return;
            }

            let tracks = [];
            let collectionItem = item;

            if (type === 'album') {
                const data = await api.getAlbum(item.id);
                tracks = data.tracks;
                collectionItem = data.album || item;
            } else if (type === 'playlist') {
                const data = await api.getPlaylist(item.uuid);
                tracks = data.tracks;
                collectionItem = data.playlist || item;
            } else if (type === 'user-playlist') {
                let playlist = await db.getPlaylist(item.id);
                if (!playlist) {
                    try {
                        playlist = await syncManager.getPublicPlaylist(item.id);
                    } catch {
                        /* ignore */
                    }
                }
                tracks = playlist ? playlist.tracks : item.tracks || [];
                collectionItem = playlist || item;
            } else if (type === 'mix') {
                const data = await api.getMix(item.id);
                tracks = data.tracks;
                collectionItem = data.mix || item;
            }

            if (tracks.length === 0) {
                showNotification(`This ${TYPE_LABELS[type]} Has No Tracks.`);
                return;
            }

            if (action === 'download') {
                if (type === 'album') {
                    await downloadAlbum(
                        collectionItem,
                        tracks,
                        api,
                        downloadQualitySettings.getQuality(),
                        lyricsManager
                    );
                } else {
                    await downloadPlaylist(
                        collectionItem,
                        tracks,
                        api,
                        downloadQualitySettings.getQuality(),
                        lyricsManager
                    );
                }
                return;
            }

            // Filter blocked tracks from collections
            tracks = contentBlockingSettings.filterTracks(tracks);

            if (action === 'add-to-queue') {
                player.addToQueue(tracks);
                if (window.renderQueueFunction) await window.renderQueueFunction();
                showNotification(`Added ${formatCount(tracks.length, 'Track')} to Queue`);
                return;
            }

            if (action === 'play-next') {
                player.addNextToQueue(tracks);
                if (window.renderQueueFunction) await window.renderQueueFunction();
                showNotification(`Playing Next: ${formatCount(tracks.length, 'Track')}`);
                return;
            }

            await playTracks(tracks, { shuffle: action === 'shuffle-play-card' });
        } catch (error) {
            console.error('Failed to handle collection action:', error);
            showNotification(`Could Not Load the ${TYPE_LABELS[type]}. Try Again.`, { type: 'error', error });
        }
        return;
    }

    if (action === 'toggle-pin') {
        const pinned = await db.togglePinned(item, type);
        showNotification(pinned ? 'Pinned to Sidebar' : 'Unpinned From Sidebar');

        if (ui && typeof ui.renderPinnedItems === 'function') {
            ui.renderPinnedItems();
        }
    }

    // Individual Track Actions
    // Check if track/artist is blocked
    const BLOCKED_PLAY_ACTIONS = new Set(['play-card', 'add-to-queue', 'play-next', 'start-mix']);
    if (type === 'track' && BLOCKED_PLAY_ACTIONS.has(action) && contentBlockingSettings.shouldHideTrack(item)) {
        showNotification('You Blocked This Track. Unblock It to Play It.');
        return;
    }

    if (action === 'add-to-queue') {
        player.addToQueue(item);
        if (window.renderQueueFunction) await window.renderQueueFunction();
        showNotification(`Added to Queue: ${item.title}`);
    } else if (action === 'play-next') {
        player.addNextToQueue(item);
        if (window.renderQueueFunction) await window.renderQueueFunction();
        showNotification(`Playing Next: ${item.title}`);
    } else if (action === 'play-card') {
        player.setQueue([item], 0);
        player.playAtIndex(0);
    } else if (action === 'start-mix') {
        navigate(`/mix/${item.mixes.TRACK_MIX}`);
    } else if (action === 'download') {
        await downloadTrackWithMetadata(item, downloadQualitySettings.getQuality(), api, lyricsManager);
    } else if (action === 'toggle-like') {
        const added = await db.toggleFavorite(type, item);
        await syncManager.syncLibraryItem(type, item, added);

        if (added && type === 'track' && scrobbler) {
            if (sonosphereSettings.isEnabled() && sonosphereSettings.shouldLoveOnLike()) {
                scrobbler.loveTrack(item);
            }
            if (lastFMStorage.isEnabled() && lastFMStorage.shouldLoveOnLike()) {
                scrobbler.loveTrack(item);
            }
            if (libreFmSettings.isEnabled() && libreFmSettings.shouldLoveOnLike()) {
                scrobbler.loveTrack(item);
            }
            if (listenBrainzSettings.isEnabled() && listenBrainzSettings.shouldLoveOnLike()) {
                scrobbler.loveTrack(item);
            }
        }

        // Update all instances of this item's like button on the page
        const id = type === 'playlist' ? item.uuid : item.id;
        const selector =
            type === 'track'
                ? `[data-track-id="${id}"] .like-btn`
                : type === 'video'
                  ? `.card[data-video-id="${id}"] .like-btn`
                  : `.card[data-${type}-id="${id}"] .like-btn, .card[data-playlist-id="${id}"] .like-btn`;

        // Also check header buttons
        const headerBtn = document.getElementById(`like-${type}-btn`);

        const elementsToUpdate = [...document.querySelectorAll(selector)];
        if (headerBtn) elementsToUpdate.push(headerBtn);

        const nowPlayingLikeBtn = document.getElementById('now-playing-like-btn');
        if (nowPlayingLikeBtn && (type === 'track' || type === 'video') && player?.currentTrack?.id === item.id) {
            elementsToUpdate.push(nowPlayingLikeBtn);
        }

        const fsLikeBtn = document.getElementById('fs-like-btn');
        if (fsLikeBtn && (type === 'track' || type === 'video') && player?.currentTrack?.id === item.id) {
            elementsToUpdate.push(fsLikeBtn);
        }

        elementsToUpdate.forEach((btn) => {
            const heartIcon = btn.querySelector('svg');
            if (heartIcon) {
                heartIcon.classList.toggle('filled', added);
                if (heartIcon.hasAttribute('fill')) {
                    heartIcon.setAttribute('fill', added ? 'currentColor' : 'none');
                }
            }
            btn.classList.toggle('active', added);
            const likeLabel = added ? 'Remove From Library' : 'Save to Library';
            btn.dataset.tooltip = likeLabel;
            btn.setAttribute('aria-label', likeLabel);
        });

        // Handle Library Page Update
        if (window.location.pathname.split('/').filter(Boolean)[0] === 'library') {
            const itemSelector =
                type === 'track'
                    ? `.track-item[data-track-id="${id}"], .card[data-track-id="${id}"]`
                    : type === 'video'
                      ? `.video-card[data-video-id="${id}"]`
                      : `.card[data-${type}-id="${id}"], .card[data-playlist-id="${id}"]`;

            const itemEl = document.querySelector(itemSelector);

            if (added) {
                await ui?.renderLibraryPage();
            } else if (itemEl) {
                const container = itemEl.parentElement;
                itemEl.remove();
                if (container.children.length === 0) container.innerHTML = createPlaceholder('Nothing Saved Here Yet.');
            }
        }
    } else if (action === 'add-to-playlist') {
        await openPlaylistPicker([item]);
    } else if (action === 'go-to-artist') {
        const artistId = extraData?.artistId || item.artist?.id || item.artists?.[0]?.id;
        const trackerSheetId = extraData?.trackerSheetId || (item.isTracker ? item.trackerInfo?.sheetId : null);

        if (trackerSheetId) {
            navigate(`/unreleased/${trackerSheetId}`);
        } else if (artistId) {
            navigate(`/artist/${(await api.catalogEntityId?.(item, 'artist', artistId)) ?? artistId}`);
        }
    } else if (action === 'go-to-album') {
        if (item.album?.id) {
            navigate(`/album/${(await api.catalogEntityId?.(item, 'album', item.album.id)) ?? item.album.id}`);
        }
    } else if (action === 'copy-link' || action === 'share') {
        // Use stored href from card if available, otherwise construct URL
        const contextMenu = document.getElementById('context-menu');
        const storedHref = contextMenu?._contextHref;
        const typeForUrl = type === 'user-playlist' ? 'userplaylist' : type;
        const url = getShareUrl(storedHref ? storedHref : `/${typeForUrl}/${item.id || item.uuid}`);

        if (await copyText(url)) {
            showNotification('Link Copied to Clipboard');
        }
    } else if (action === 'copy-link-at-time') {
        const seconds = Math.floor(player.activeElement.currentTime);
        if (await copyText(getShareUrl(`/${type}/${item.id}?t=${seconds}`))) {
            showNotification(`Link to ${formatTime(seconds)} Copied to Clipboard`);
        }
    } else if (action === 'open-in-new-tab') {
        // Use stored href from card if available, otherwise construct URL
        const contextMenu = document.getElementById('context-menu');
        const storedHref = contextMenu?._contextHref;
        const url = storedHref
            ? `${window.location.origin}${storedHref}`
            : `${window.location.origin}/${type}/${item.id || item.uuid}`;
        const safeUrl = sanitizeHttpUrl(url);
        if (safeUrl) {
            window.open(safeUrl, '_blank', 'noopener,noreferrer');
        }
    } else if (action === 'open-in-harmony') {
        const gtin = item.upc || item.gtin || '';
        const harmonyUrl = `https://harmony.pulsewidth.org.uk/release?url=&gtin=${encodeURIComponent(gtin)}&region=&musicbrainz=&deezer=&itunes=&spotify=&beatport=`;
        window.open(harmonyUrl, '_blank', 'noopener,noreferrer');
    } else if (action === 'track-info') {
        showTrackInfo(item);
    } else if (action === 'open-original-url') {
        // Open the original source URL for the track
        let url = null;

        if (item.isTracker && item.trackerInfo && item.trackerInfo.sourceUrl) {
            url = item.trackerInfo.sourceUrl;
        } else if (item.remoteUrl) {
            url = item.remoteUrl;
        }

        const safeUrl = url ? sanitizeHttpUrl(url) : '';
        if (safeUrl) {
            window.open(safeUrl, '_blank', 'noopener,noreferrer');
        } else {
            showNotification('This Track Has No Original URL.');
        }
    } else if (action === 'block-track') {
        if (contentBlockingSettings.isTrackBlocked(item.id)) {
            contentBlockingSettings.unblockTrack(item.id);
            showNotification(`Unblocked ${item.title}`);
        } else {
            contentBlockingSettings.blockTrack(item);
            showNotification(`Blocked ${item.title}`);
        }
    } else if (action === 'block-album') {
        const albumId = type === 'album' ? item.id : item.album?.id;
        const albumTitle = type === 'album' ? item.title || item.name : item.album?.title || item.album?.name;
        const albumArtist =
            type === 'album' ? item.artist?.name || item.artist : item.album?.artist?.name || item.album?.artist;

        if (!albumId) {
            showNotification('This Track Has No Album to Block.');
            return;
        }

        const albumObj = { id: albumId, title: albumTitle, artist: albumArtist };

        if (contentBlockingSettings.isAlbumBlocked(albumId)) {
            contentBlockingSettings.unblockAlbum(albumId);
            showNotification(`Unblocked ${albumTitle || 'Album'}`);
        } else {
            contentBlockingSettings.blockAlbum(albumObj);
            showNotification(`Blocked ${albumTitle || 'Album'}`);
        }
    } else if (action === 'block-artist') {
        const artistId = type === 'artist' ? item.id : item.artist?.id || item.artists?.[0]?.id;
        const artistName = item.artist?.name || item.artists?.[0]?.name || item.name;

        if (!artistId) {
            showNotification('This Track Has No Artist to Block.');
            return;
        }

        const artistObj = { id: artistId, name: artistName };

        if (contentBlockingSettings.isArtistBlocked(artistId)) {
            contentBlockingSettings.unblockArtist(artistId);
            showNotification(`Unblocked ${artistName || 'Artist'}`);
        } else {
            contentBlockingSettings.blockArtist(artistObj);
            showNotification(`Blocked ${artistName || 'Artist'}`);
        }
    } else if (action === 'remove-from-playlist') {
        const playlistId = document.getElementById('context-menu')._contextPlaylistId;
        const updatedPlaylist = await db.removeTrackFromPlaylist(playlistId, item.id, item.type || 'track');
        await syncManager.syncUserPlaylist(updatedPlaylist, 'update');
        const content = document.querySelector('.main-content');
        const { scrollTop } = content;
        await UIRenderer.instance.renderPlaylistPage(playlistId, 'user');
        content.scrollTop = scrollTop;
        showNotification(`Removed ${item.title} From the Playlist`);
    } else if (action === 'edit-user-playlist') {
        openPlaylistEditor({ playlist: await db.getPlaylist(item.id) });
    } else if (action === 'export-user-playlist') {
        const { left, top } = document.getElementById('context-menu').getBoundingClientRect();
        showExportPlaylistMenu({ left, top }, item.id);
    } else if (action === 'delete-user-playlist') {
        const isConfirmed = await showConfirmDialog({
            title: 'Delete Playlist',
            message: `“${item.name || item.title}” Is Deleted for Good. This Cannot Be Undone.`,
            confirmLabel: 'Delete',
            isDanger: true,
        });
        if (!isConfirmed) return;
        await db.deletePlaylist(item.id);
        await syncManager.syncUserPlaylist({ id: item.id }, 'delete');
        if (window.location.pathname === '/library') await UIRenderer.instance.renderLibraryPage();
        else if (window.location.pathname === `/userplaylist/${item.id}`) navigate('/library');
    }
}
