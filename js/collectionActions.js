import { db } from './db.js';
import { syncManager } from './accounts/pocketbase.js';
import { downloadAlbum, downloadDiscography, downloadLikedTracks, downloadPlaylist } from './downloads.js';
import { SVG_ANIMATE_SPIN } from './icons.ts';
import { MusicAPI } from './music-api.js';
import { showNotification } from './notifications.js';
import { Player } from './player.js';
import { openPlaylistPicker } from './playlistDialogs.js';
import { downloadQualitySettings } from './storage.js';
import { showAlertDialog } from './ui/components/index.js';

const ALBUM_FETCH_CHUNK_SIZE = 8;

const byId = (id) => document.getElementById(id);

/** Returns the id in the current path, for example "42" in /album/42 and /album/t/42. */
const getRouteId = () => {
    const [, , second, third] = window.location.pathname.split('/');
    return second === 't' ? third : second;
};

/** Returns a shuffled copy of a list (Fisher-Yates). */
export function shuffled(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

/**
 * Replaces the queue with a list of tracks and starts playing it.
 *
 * @param {object[]} tracks
 * @param {{ shuffle?: boolean }} [options={}]
 */
export async function playTracks(tracks, { shuffle = false, startTime = 0 } = {}) {
    if (tracks.length === 0) {
        showNotification('There Is Nothing to Play Here Yet.');
        return;
    }
    const player = Player.instance;
    await player.setQueue(shuffle ? shuffled(tracks) : tracks, 0);
    byId('shuffle-btn')?.classList.remove('active');
    await player.playTrackFromQueue(startTime);
}

/** Runs a task while its button is disabled and shows a spinner in place of its icon. */
async function runBusy(button, failureMessage, task) {
    const originalHTML = button.innerHTML;
    button.disabled = true;
    const icon = button.querySelector('svg');
    if (icon) icon.outerHTML = SVG_ANIMATE_SPIN(20);
    try {
        await task();
    } catch (error) {
        console.error(failureMessage, error);
        showNotification(failureMessage, { type: 'error', error });
    } finally {
        button.disabled = false;
        button.innerHTML = originalHTML;
    }
}

async function getPlaylistWithTracks(playlistId) {
    const stored =
        (await db.getPlaylist(playlistId)) || (await syncManager.getPublicPlaylist(playlistId).catch(() => null));
    if (stored) return { playlist: { ...stored, title: stored.name || stored.title }, tracks: stored.tracks || [] };
    return MusicAPI.instance.getPlaylist(playlistId);
}

async function getArtistTracks(artistId) {
    const api = MusicAPI.instance;
    const artist = await api.getArtist(artistId);
    const releases = [...(artist.albums || []), ...(artist.eps || [])];
    const tracks = new Map();
    for (let i = 0; i < releases.length; i += ALBUM_FETCH_CHUNK_SIZE) {
        const results = await Promise.allSettled(
            releases.slice(i, i + ALBUM_FETCH_CHUNK_SIZE).map((release) => api.getAlbum(release.id))
        );
        for (const result of results) {
            if (result.status === 'fulfilled') result.value.tracks.forEach((track) => tracks.set(track.id, track));
        }
    }
    return tracks.size > 0 ? [...tracks.values()] : artist.tracks || [];
}

function openDiscographyDialog(artist, button, lyricsManager) {
    const modal = byId('discography-download-modal');
    const releasesOf = (type) => (artist.eps || []).filter((release) => release.type === type);
    const groups = [
        { checkbox: 'download-albums', counter: 'albums-count', releases: artist.albums || [] },
        { checkbox: 'download-eps', counter: 'eps-count', releases: releasesOf('EP') },
        { checkbox: 'download-singles', counter: 'singles-count', releases: releasesOf('SINGLE') },
    ];
    byId('discography-artist-name').textContent = artist.name;
    groups.forEach(({ checkbox, counter, releases }) => {
        byId(counter).textContent = releases.length;
        byId(checkbox).checked = true;
    });

    const close = () => modal.classList.remove('active');
    byId('cancel-discography-download').onclick = close;
    modal.querySelector('.modal-overlay').onclick = close;
    byId('start-discography-download').onclick = async () => {
        const selected = groups.filter(({ checkbox }) => byId(checkbox).checked).flatMap(({ releases }) => releases);
        if (selected.length === 0) {
            await showAlertDialog({
                title: 'Nothing Selected',
                message: 'Choose at Least One Type of Release to Download.',
            });
            return;
        }
        close();
        await runBusy(button, 'Could Not Download the Discography. Try Again.', () =>
            downloadDiscography(
                artist,
                selected,
                MusicAPI.instance,
                downloadQualitySettings.getQuality(),
                lyricsManager
            )
        );
    };
    modal.classList.add('active');
}

/**
 * Wires the play, shuffle, and download buttons of album, playlist, mix, artist, and liked song headers.
 *
 * @param {object} lyricsManager
 */
export function initializeCollectionActions(lyricsManager) {
    const api = MusicAPI.instance;
    const quality = () => downloadQualitySettings.getQuality();

    const actions = {
        'play-album-btn': () =>
            document
                .querySelector('#album-detail-tracklist .track-item:not(.unavailable):not(.blocked)')
                ?.dispatchEvent(new MouseEvent('click', { bubbles: true })),
        'shuffle-album-btn': (button) =>
            runBusy(button, 'Could Not Shuffle the Album. Try Again.', async () => {
                const { tracks } = await api.getAlbum(getRouteId());
                await playTracks(tracks, { shuffle: true });
            }),
        'add-album-to-playlist-btn': (button) =>
            runBusy(button, 'Could Not Load the Album. Try Again.', async () => {
                const { tracks } = await api.getAlbum(getRouteId());
                await openPlaylistPicker(tracks);
            }),
        'download-album-btn': (button) =>
            runBusy(button, 'Could Not Download the Album. Try Again.', async () => {
                const { album, tracks } = await api.getAlbum(getRouteId());
                await downloadAlbum(album, tracks, api, quality(), lyricsManager);
            }),
        'download-playlist-btn': (button) =>
            runBusy(button, 'Could Not Download the Playlist. Try Again.', async () => {
                const { playlist, tracks } = await getPlaylistWithTracks(getRouteId());
                await downloadPlaylist(playlist, tracks, api, quality(), lyricsManager);
            }),
        'download-mix-btn': (button) =>
            runBusy(button, 'Could Not Download the Mix. Try Again.', async () => {
                const { mix, tracks } = await api.getMix(getRouteId());
                await downloadPlaylist(mix, tracks, api, quality(), lyricsManager);
            }),
        'shuffle-artist-btn': (button) =>
            runBusy(button, 'Could Not Shuffle This Artist. Try Again.', async () => {
                await playTracks(await getArtistTracks(getRouteId()), { shuffle: true });
            }),
        'download-discography-btn': (button) =>
            runBusy(button, 'Could Not Load This Artist. Try Again.', async () => {
                const artist = await api.getArtist(getRouteId());
                openDiscographyDialog(artist, button, lyricsManager);
            }),
        'shuffle-liked-tracks-btn': async () => playTracks(await db.getFavorites('track'), { shuffle: true }),
        'download-liked-tracks-btn': (button) =>
            runBusy(button, 'Could Not Download Your Liked Songs. Try Again.', async () => {
                await downloadLikedTracks(await db.getFavorites('track'), api, quality(), lyricsManager);
            }),
    };

    document.addEventListener('click', (event) => {
        const button = event.target.closest('button');
        if (!button || button.disabled) return;
        const action = actions[button.id];
        if (action) void action(button);
    });
}
