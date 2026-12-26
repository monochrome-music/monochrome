import { downloadTextFile } from './fileDownload.ts';
import { db } from './db.js';
import { MusicAPI } from './music-api.js';
import { showNotification } from './notifications.js';
import { generateFullCSV, generateFullJSON } from './playlist-generator.js';
import { sanitizeForFilename } from './fileNames.js';
import { positionMenu } from './menus.js';

const FORMATS = {
    csv: { generate: generateFullCSV, mime: 'text/csv;charset=utf-8' },
    json: { generate: generateFullJSON, mime: 'application/json;charset=utf-8' },
};

function trackNeedsEnrichment(track) {
    if (!track?.id || track.isPodcast || track.isTracker) return false;
    return !track.isrc || !track.album?.title || !track.album?.artist?.name || track.trackNumber == null;
}

async function enrichTrack(track) {
    try {
        const full = await MusicAPI.instance.getTrackMetadata(track.id);
        if (!full) return track;
        const hasAlbum = track.album?.title && track.album.artist?.name;
        return {
            ...track,
            title: track.title || full.title || null,
            isrc: track.isrc || full.isrc || null,
            trackNumber: track.trackNumber ?? full.trackNumber ?? null,
            copyright: track.copyright || full.copyright || null,
            version: track.version || full.version || null,
            explicit: track.explicit || Boolean(full.explicit),
            duration: track.duration || full.duration || null,
            artists: track.artists?.length ? track.artists : full.artists || [],
            artist: track.artist || full.artist || null,
            streamStartDate: track.streamStartDate || full.streamStartDate || null,
            album:
                hasAlbum || !full.album
                    ? track.album || null
                    : {
                          id: full.album.id ?? track.album?.id ?? null,
                          title: full.album.title ?? track.album?.title ?? null,
                          cover: full.album.cover ?? track.album?.cover ?? null,
                          releaseDate: full.album.releaseDate ?? track.album?.releaseDate ?? null,
                          artist: full.album.artist ?? track.album?.artist ?? null,
                          numberOfTracks: full.album.numberOfTracks ?? track.album?.numberOfTracks ?? null,
                      },
        };
    } catch (error) {
        console.warn(`Failed to enrich track ${track.id}:`, error);
        return track;
    }
}

async function exportUserPlaylist(playlistId, format) {
    const playlist = await db.getPlaylist(playlistId);
    if (!playlist) {
        showNotification('This Playlist No Longer Exists.');
        return;
    }
    const storedTracks = Array.isArray(playlist.tracks) ? playlist.tracks : [];
    if (storedTracks.some(trackNeedsEnrichment)) showNotification('Fetching Track Details for the Export…');
    const tracks = await Promise.all(
        storedTracks.map((track) => (trackNeedsEnrichment(track) ? enrichTrack(track) : track))
    );
    const { generate, mime } = FORMATS[format];
    downloadTextFile(generate(playlist, tracks), `${sanitizeForFilename(playlist.name || 'playlist')}.${format}`, mime);
}

/**
 * Opens the export format menu at a screen position.
 *
 * @param {{ left: number, top: number }} position
 * @param {string} playlistId
 */
export function showExportPlaylistMenu({ left, top }, playlistId) {
    const menu = document.getElementById('export-playlist-menu');
    const closeMenu = () => {
        menu.style.display = 'none';
        document.removeEventListener('click', closeMenu);
    };
    menu.onclick = async (event) => {
        const format = event.target.closest('li')?.dataset.exportFormat;
        if (!format) return;
        event.stopPropagation();
        closeMenu();
        try {
            await exportUserPlaylist(playlistId, format);
        } catch (error) {
            console.error('Failed to export playlist:', error);
            showNotification('Could Not Export the Playlist. Try Again.', { type: 'error', error });
        }
    };
    positionMenu(menu, left, top);
    setTimeout(() => document.addEventListener('click', closeMenu), 0);
}
