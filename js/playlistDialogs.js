import { db } from './db.js';
import { authManager } from './accounts/auth.js';
import { syncManager } from './accounts/pocketbase.js';
import { showNotification } from './notifications.js';
import { SVG_CHECK, SVG_PLUS } from './icons.ts';
import { copyText, getShareUrl } from './sharing.js';
import { escapeHtml, formatCount } from './text.js';

const IMPORT_TYPES = ['csv', 'jspf', 'xspf', 'xml', 'm3u'];

const byId = (id) => document.getElementById(id);

/**
 * Shows one import format panel and clears the file inputs of the others.
 *
 * @param {string} importType One of IMPORT_TYPES
 */
export function selectImportType(importType) {
    document.querySelectorAll('.import-tab').forEach((tab) => {
        const isActive = tab.dataset.importType === importType;
        tab.classList.toggle('active', isActive);
        tab.setAttribute('aria-selected', String(isActive));
    });
    IMPORT_TYPES.forEach((type) => {
        byId(`${type}-import-panel`).style.display = type === importType ? '' : 'none';
        if (type !== importType) resetFileInput(byId(`${type}-file-input`));
    });
}

function resetFileInput(input) {
    input.value = '';
    input.dispatchEvent(new Event('change', { bubbles: true }));
}

/**
 * Opens the playlist form, either empty (create) or filled from an existing playlist (edit).
 *
 * @param {{ playlist?: object|null, pendingTracks?: object[]|null, allowImport?: boolean }} [options={}]
 */
export function openPlaylistEditor({ playlist = null, pendingTracks = null, allowImport = false } = {}) {
    const modal = byId('playlist-modal');
    byId('playlist-modal-title').textContent = playlist ? 'Edit Playlist' : 'Create Playlist';
    byId('playlist-modal-save').textContent = playlist ? 'Save' : 'Create Playlist';
    byId('playlist-name-input').value = playlist?.name || '';
    byId('playlist-description-input').value = playlist?.description || '';
    const publicToggle = byId('playlist-public-toggle');
    const publicDesc = byId('playlist-public-desc');
    const signedIn = Boolean(authManager.user);
    publicToggle.disabled = !signedIn;
    if (publicDesc) {
        publicDesc.textContent = signedIn
            ? 'Anyone With the Link Can View It.'
            : 'Sign In to Share Playlists. Public Links Only Work for Synced Playlists.';
    }
    publicToggle.checked = signedIn && Boolean(playlist?.isPublic);

    byId('playlist-cover-file-input').value = '';
    const coverInput = byId('playlist-cover-input');
    coverInput.value = playlist?.cover || '';
    coverInput.style.display = playlist?.cover ? '' : 'none';
    byId('playlist-cover-toggle-url-btn').textContent = playlist?.cover ? 'Hide Image URL' : 'Use Image URL';
    byId('playlist-cover-upload-status').style.display = 'none';

    const shareBtn = byId('playlist-share-btn');
    shareBtn.style.display = signedIn && playlist?.isPublic ? '' : 'none';
    shareBtn.onclick = async () => {
        if (!authManager.user) {
            showNotification('Sign In to Share Playlists. Public Links Only Work for Synced Playlists.');
            return;
        }
        const url = getShareUrl(`/userplaylist/${playlist.id}`);
        showNotification((await copyText(url)) ? 'Link Copied to Clipboard' : url);
    };

    byId('import-section').style.display = allowImport ? '' : 'none';
    selectImportType('csv');
    resetFileInput(byId('csv-file-input'));

    modal.dataset.editingId = playlist?.id || '';
    modal._pendingTracks = pendingTracks;
    modal.classList.add('active');
    byId('playlist-name-input').focus();
}

const trackKey = (track) => `${track.type || 'track'}:${track.id}`;

/**
 * Opens the playlist picker. Choosing a playlist that already holds every track removes them from it.
 *
 * @param {object[]} tracks Tracks to add
 */
export async function openPlaylistPicker(tracks) {
    const modal = byId('playlist-select-modal');
    const list = byId('playlist-select-list');
    const playlists = await db.getPlaylists(true);
    const keys = tracks.map(trackKey);

    const containsAll = (playlist) => {
        const existing = new Set((playlist.tracks || []).map(trackKey));
        return keys.every((key) => existing.has(key));
    };

    list.innerHTML = `
        <button type="button" class="modal-option" data-create>
            ${SVG_PLUS(20)}
            <span class="modal-option-label">New Playlist</span>
        </button>
        ${playlists
            .map((playlist) => {
                const added = containsAll(playlist);
                return `
                <button type="button" class="modal-option" data-id="${escapeHtml(playlist.id)}" aria-pressed="${added}">
                    <span class="modal-option-label">${escapeHtml(playlist.name)}</span>
                    <span class="modal-option-note">${added ? `${SVG_CHECK(18)} Added` : formatCount(playlist.tracks?.length || 0, 'Track')}</span>
                </button>`;
            })
            .join('')}
    `;

    const close = () => modal.classList.remove('active');

    list.onclick = async (event) => {
        const option = event.target.closest('.modal-option');
        if (!option) return;
        close();

        if ('create' in option.dataset) {
            openPlaylistEditor({ pendingTracks: tracks });
            return;
        }

        const playlist = playlists.find((p) => String(p.id) === option.dataset.id);
        const label = tracks.length === 1 ? tracks[0].title : formatCount(tracks.length, 'Track');
        try {
            if (containsAll(playlist)) {
                for (const track of tracks)
                    await db.removeTrackFromPlaylist(playlist.id, track.id, track.type || 'track');
                showNotification(`Removed ${label} From ${playlist.name}`);
            } else {
                await db.addTracksToPlaylist(playlist.id, tracks);
                showNotification(`Added ${label} to ${playlist.name}`);
            }
            await syncManager.syncUserPlaylist(await db.getPlaylist(playlist.id), 'update');
        } catch (error) {
            console.error('Failed to update playlist:', error);
            showNotification('Could Not Update the Playlist. Try Again.', { type: 'error', error });
        }
    };
    byId('playlist-select-cancel').onclick = close;
    modal.querySelector('.modal-overlay').onclick = close;
    modal.classList.add('active');
}
