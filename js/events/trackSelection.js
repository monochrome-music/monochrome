import { formatCount } from '../text.js';
import { trackDataStore } from '../trackMetadata.js';
import { downloadQualitySettings, keyboardShortcuts } from '../storage.js';
import { showNotification } from '../notifications.js';
import { downloadTrackWithMetadata } from '../downloads.js';
import { saveTracksToFavorites } from '../favorites.js';
import { openPlaylistPicker } from '../playlistDialogs.js';
import { db } from '../db.js';
import { hapticLongPress } from '../haptics.js';
import {
    SVG_CHECKBOX,
    SVG_CHECKBOX_CHECKED,
    SVG_CLOSE,
    SVG_DOWNLOAD,
    SVG_HEART,
    SVG_LIST,
    SVG_LIST_PLUS,
    SVG_PLAY,
} from '../icons.js';
import { MusicAPI } from '../music-api.js';
import { LyricsManager } from '../lyrics.js';
import { Player } from '../player.js';

// Selecting several tracks at once and acting on the selection.

let copiedTracks = [];

export const trackSelection = {
    selectedIds: new Set(),
    lastClickedId: null,
    isSelecting: false,
};

let longPressTimer = null;

export let isLongPress = false;

export let longPressTrackItem = null;

const LONG_PRESS_DURATION = 500;

export function handleTrackTouchStart(e) {
    if (!('ontouchstart' in window)) return;
    if (e.target.closest('button, a, input')) return;
    const trackItem = e.target.closest('.track-item');
    if (!trackItem || trackItem.classList.contains('unavailable')) return;

    isLongPress = false;
    longPressTrackItem = trackItem;

    longPressTimer = setTimeout(async () => {
        isLongPress = true;
        toggleTrackSelection(trackItem, true, false);
        await hapticLongPress();
    }, LONG_PRESS_DURATION);
}

export function handleTrackTouchMove(_e) {
    if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
    }
}

export function handleTrackTouchEnd(_e) {
    if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
    }
    setTimeout(() => {
        isLongPress = false;
        longPressTrackItem = null;
    }, 100);
}

/** Tells whether a mouse or key event holds the keys of a selection shortcut. */
function matchesSelectionShortcut(e, action, isDefaultHeld) {
    const shortcut = keyboardShortcuts.getShortcutForAction(action);
    if (!shortcut) return isDefaultHeld;
    const shortcutKey = shortcut.key?.toLowerCase();

    if (['control', 'shift', 'alt', 'meta'].includes(shortcutKey)) {
        if (shortcut.ctrl && !(e.ctrlKey || e.metaKey)) return false;
        if (shortcut.shift && !e.shiftKey) return false;
        if (shortcut.alt && !e.altKey) return false;
        return true;
    }

    return (
        (shortcut.ctrl ? e.ctrlKey || e.metaKey : !e.ctrlKey && !e.metaKey) &&
        (shortcut.shift ? e.shiftKey : !e.shiftKey) &&
        (shortcut.alt ? e.altKey : !e.altKey) &&
        e.key?.toLowerCase() === shortcutKey
    );
}

export const isMultiSelectToggle = (e) => matchesSelectionShortcut(e, 'multiSelectToggle', e.ctrlKey || e.metaKey);

export const isMultiSelectRange = (e) => matchesSelectionShortcut(e, 'multiSelectRange', e.shiftKey);

/** Returns the selected tracks of the current page, in list order. */
export function getSelectedTracks() {
    return [...document.querySelectorAll('#main-content .page.active .track-item.selected')]
        .map((item) => trackDataStore.get(item))
        .filter(Boolean);
}

function updateCheckbox(checkbox, checked) {
    if (checkbox) {
        checkbox.innerHTML = checked ? SVG_CHECKBOX_CHECKED(18) : SVG_CHECKBOX(18);
        checkbox.classList.toggle('checked', checked);
        checkbox.setAttribute('aria-pressed', String(checked));
    }
}

export function toggleTrackSelection(trackItem, ctrlHeld, shiftHeld) {
    const trackId = trackItem.dataset.trackId;
    const isSelected = trackSelection.selectedIds.has(trackId);

    if (ctrlHeld) {
        if (isSelected) {
            trackSelection.selectedIds.delete(trackId);
            trackItem.classList.remove('selected');
            updateCheckbox(trackItem.querySelector('.track-checkbox'), false);
        } else {
            trackSelection.selectedIds.add(trackId);
            trackItem.classList.add('selected');
            updateCheckbox(trackItem.querySelector('.track-checkbox'), true);
        }
        trackSelection.lastClickedId = trackId;
    } else if (shiftHeld && trackSelection.lastClickedId && trackSelection.lastClickedId !== trackId) {
        const parentList = trackItem.closest('.track-list') || trackItem.closest('#main-content');
        const allTrackElements = Array.from(parentList.querySelectorAll('.track-item'));
        const lastIndex = allTrackElements.findIndex((el) => el.dataset.trackId === trackSelection.lastClickedId);
        const currentIndex = allTrackElements.findIndex((el) => el.dataset.trackId === trackId);

        if (lastIndex !== -1 && currentIndex !== -1) {
            const start = Math.min(lastIndex, currentIndex);
            const end = Math.max(lastIndex, currentIndex);
            for (let i = start; i <= end; i++) {
                const el = allTrackElements[i];
                trackSelection.selectedIds.add(el.dataset.trackId);
                el.classList.add('selected');
                updateCheckbox(el.querySelector('.track-checkbox'), true);
            }
        }
    } else {
        if (!isSelected) {
            trackSelection.selectedIds.add(trackId);
            trackItem.classList.add('selected');
            updateCheckbox(trackItem.querySelector('.track-checkbox'), true);
        } else {
            trackSelection.selectedIds.delete(trackId);
            trackItem.classList.remove('selected');
            updateCheckbox(trackItem.querySelector('.track-checkbox'), false);
        }
        trackSelection.lastClickedId = trackId;
    }

    showSelectionState();
}

function showSelectionState() {
    trackSelection.isSelecting = trackSelection.selectedIds.size > 0;
    document.body.classList.toggle('multi-select-mode', trackSelection.isSelecting);
    updateSelectionBar();
}

// Ctrl+A, Ctrl+C, and Ctrl+V select the open playlist and copy its tracks into another one
document.addEventListener('keydown', async (e) => {
    const el = document.activeElement;
    if (['INPUT', 'TEXTAREA'].includes(el?.tagName) || el?.isContentEditable) return;

    const key = (e.key || '').toLowerCase();
    if (!(e.ctrlKey || e.metaKey)) return;

    if (key === 'a') {
        const list = document.querySelector('.page.active #playlist-detail-tracklist');
        const items = list?.querySelectorAll('.track-item');
        if (!items?.length) return;

        e.preventDefault();
        items.forEach((item) => {
            const id = item.dataset.trackId;
            if (id) {
                trackSelection.selectedIds.add(id);
                item.classList.add('selected');
                updateCheckbox(item.querySelector('.track-checkbox'), true);
            }
        });
        trackSelection.lastClickedId = null;
        showSelectionState();
    }

    if (key === 'c') {
        if (!trackSelection.selectedIds.size) return;

        const list = document.querySelector('.page.active #playlist-detail-tracklist');
        if (!list) return;

        const tracks = [...list.querySelectorAll('.track-item')]
            .filter((item) => trackSelection.selectedIds.has(item.dataset.trackId))
            .map((item) => trackDataStore.get(item))
            .filter(Boolean);

        if (!tracks.length) return;
        copiedTracks = tracks.map((track) => ({ ...track }));
        e.preventDefault();
        showNotification(`Copied ${formatCount(copiedTracks.length, 'Track')}`);
    }

    if (key === 'v') {
        if (!copiedTracks.length) return;
        const match = window.location.pathname.match(/^\/userplaylist\/([^/]+)$/);
        if (!match) return;
        e.preventDefault();
        try {
            const playlist = await db.addTracksToPlaylist(match[1], copiedTracks);
            window.dispatchEvent(
                new CustomEvent('playlist-refresh', {
                    detail: { playlist },
                })
            );
            showNotification(`Pasted ${formatCount(copiedTracks.length, 'Track')} Into ${playlist.name}`);
        } catch (error) {
            console.error('Failed to paste tracks:', error);
            showNotification('Could Not Paste the Tracks. Try Again.', 'error');
        }
    }
});

export function clearSelection() {
    trackSelection.selectedIds.clear();
    trackSelection.lastClickedId = null;
    document.querySelectorAll('.track-item.selected').forEach((el) => {
        el.classList.remove('selected');
    });
    document.querySelectorAll('.track-checkbox').forEach((checkbox) => {
        checkbox.innerHTML = SVG_CHECKBOX(18);
        checkbox.classList.remove('checked');
    });
    showSelectionState();
}

function updateSelectionBar() {
    let bar = document.getElementById('selection-bar');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'selection-bar';
        bar.className = 'selection-bar';
        bar.innerHTML = `
            <span class="selection-count"></span>
            <div class="selection-actions">
                <button type="button" class="btn-icon" data-action="play-selected" aria-label="Play" data-tooltip="Play">${SVG_PLAY(20)}</button>
                <button type="button" class="btn-icon" data-action="add-to-queue-selected" aria-label="Add to Queue" data-tooltip="Add to Queue">${SVG_LIST(20)}</button>
                <button type="button" class="btn-icon" data-action="add-to-playlist-selected" aria-label="Add to Playlist" data-tooltip="Add to Playlist">${SVG_LIST_PLUS(20)}</button>
                <button type="button" class="btn-icon" data-action="like-selected" aria-label="Save to Library" data-tooltip="Save to Library">${SVG_HEART(20)}</button>
                <button type="button" class="btn-icon" data-action="download-selected" aria-label="Download" data-tooltip="Download">${SVG_DOWNLOAD(20)}</button>
                <button type="button" class="btn-icon" data-action="clear-selection" aria-label="Clear Selection" data-tooltip="Clear Selection">${SVG_CLOSE(20)}</button>
            </div>
        `;
        document.body.appendChild(bar);

        bar.querySelectorAll('button').forEach((btn) => {
            btn.addEventListener('click', () => handleSelectionAction(btn.dataset.action));
        });
    }

    const count = trackSelection.selectedIds.size;
    bar.querySelector('.selection-count').textContent = `${count} Selected`;
    bar.classList.toggle('visible', count > 0);
}

async function handleSelectionAction(action) {
    const selectedTracks = getSelectedTracks();
    if (selectedTracks.length === 0 && action !== 'clear-selection') return;

    switch (action) {
        case 'play-selected':
            if (selectedTracks.length > 0) {
                Player.instance.setQueue(selectedTracks, 0);
                document.getElementById('shuffle-btn').classList.remove('active');
                Player.instance.playTrackFromQueue();
            }
            break;
        case 'add-to-queue-selected':
            if (selectedTracks.length > 0) {
                Player.instance.addToQueue(selectedTracks);
                if (window.renderQueueFunction) await window.renderQueueFunction();
                showNotification(`Added ${formatCount(selectedTracks.length, 'Track')} to Queue`);
            }
            break;
        case 'add-to-playlist-selected':
            if (selectedTracks.length > 0) {
                await openPlaylistPicker(selectedTracks);
            }
            break;
        case 'download-selected':
            if (selectedTracks.length > 0) {
                showNotification(`Downloading ${formatCount(selectedTracks.length, 'Track')}`);
                for (const track of selectedTracks) {
                    await downloadTrackWithMetadata(
                        track,
                        downloadQualitySettings.getQuality(),
                        MusicAPI.instance.catalogAPI,
                        LyricsManager.instance
                    );
                }
            }
            break;
        case 'like-selected':
            await saveTracksToFavorites(selectedTracks);
            showNotification(`Saved ${formatCount(selectedTracks.length, 'Track')} to Library`);
            break;
        case 'clear-selection':
            clearSelection();
            break;
    }
}
