// What each keyboard shortcut does. The keys themselves live in keyboardShortcuts, where people can change them.
import { clearLyricsPanelSync } from './lyrics.js';
import { hasOpenModal } from './modal.js';
import { navigate } from './navigation.js';
import { showNotification } from './notifications.js';
import { getPages, openPage } from './pageIndex.js';
import { showCustomizeShortcuts } from './shortcutDialogs.js';
import { matchesShortcut } from './shortcutKeys.ts';
import { sidePanelManager } from './side-panel.js';
import { keyboardShortcuts, STUDIO_DEFAULTS } from './storage.js';
import { cycleLoopWithNotice, nudgeStudioValue, openStudioPanel } from './studioPanel.js';
import { UIRenderer } from './ui.js';

const VOLUME_STEP = 0.1;
/** Actions that go on while the keys are held down. The others run once per press. */
const REPEATING_ACTIONS = new Set([
    'seekForward',
    'seekBackward',
    'volumeUp',
    'volumeDown',
    'pitchDown',
    'pitchUp',
    'speedDown',
    'speedUp',
]);

const press = (id) => document.getElementById(id).click();
const isFullscreenOpen = () => getComputedStyle(document.getElementById('fullscreen-cover-overlay')).display !== 'none';

let actions = {};
let closeFullscreenPlayer = async () => {};

/** Opens a page or tab, also from the full-screen player, which would otherwise stay on top of it. */
export function goToPage(page) {
    if (isFullscreenOpen()) void closeFullscreenPlayer();
    openPage(page);
}

/**
 * @param {object} player
 * @param {{ closeFullscreen: () => Promise<void>, toggleCommandPalette: () => void }} options
 * @returns {Record<string, () => unknown>} One function per action
 */
export function createKeyboardActions(player, { closeFullscreen, toggleCommandPalette }) {
    /** Runs the action for the current song, or says why it cannot. */
    const withTrack = (run) => () => {
        if (player.currentTrack) return run(player.currentTrack);
        showNotification('Nothing Is Playing Yet.');
    };
    /** Presses a button of the player bar. The bar hides the ones that do not apply to the song. */
    const pressForTrack = (id) =>
        withTrack(() => {
            if (document.getElementById(id).style.display === 'none') {
                showNotification('That Is Not Available for This Song.');
            } else {
                press(id);
            }
        });
    const withVisualizer = (run) => () => {
        const presets = UIRenderer.instance.visualizer?.presets?.butterchurn;
        if (presets) run(presets);
    };
    const pageActions = Object.fromEntries(
        getPages()
            .filter(({ shortcut }) => shortcut)
            .map((page) => [page.shortcut, () => goToPage(page)])
    );

    return {
        commandPalette: toggleCommandPalette,
        shortcutsHelp: () => showCustomizeShortcuts(),
        search: () => document.getElementById('search-input').focus(),
        escape: () => {
            // Closes the topmost layer only: a side panel first, then the full-screen player
            if (sidePanelManager.currentView) {
                sidePanelManager.close();
                clearLyricsPanelSync(player.activeElement, sidePanelManager.panel);
            } else if (isFullscreenOpen()) {
                void closeFullscreen();
            }
        },

        playPause: () => player.handlePlayPause(),
        seekForward: () => player.seekForward(),
        seekBackward: () => player.seekBackward(),
        nextTrack: () => player.playNext(),
        previousTrack: () => player.playPrev(),
        volumeUp: () => player.setVolume(player.userVolume + VOLUME_STEP),
        volumeDown: () => player.setVolume(player.userVolume - VOLUME_STEP),
        mute: () => {
            player.activeElement.muted = !player.activeElement.muted;
        },
        shuffle: () => press('shuffle-btn'),
        repeat: () => press('repeat-btn'),
        infiniteRadio: () => press('home-start-infinite-radio-btn'),
        sleepTimer: () => press('sleep-timer-btn'),

        studio: () => openStudioPanel(player),
        pitchDown: () => nudgeStudioValue(player, 'pitch', -1),
        pitchUp: () => nudgeStudioValue(player, 'pitch', 1),
        speedDown: () => nudgeStudioValue(player, 'speed', -0.05),
        speedUp: () => nudgeStudioValue(player, 'speed', 0.05),
        loopSection: () => cycleLoopWithNotice(player),
        resetStudio: () => {
            player.setStudioValues({ ...STUDIO_DEFAULTS });
            showNotification('Studio Is Back to Normal.');
        },

        likeTrack: pressForTrack('now-playing-like-btn'),
        addToPlaylist: pressForTrack('now-playing-add-playlist-btn'),
        downloadTrack: pressForTrack('download-current-btn'),
        openTrackAlbum: withTrack(async (track) => {
            if (!track.album?.id) return showNotification('This Song Has No Album Page.');
            const id = await UIRenderer.instance.api.catalogEntityId?.(track, 'album', track.album.id);
            navigate(`/album/${id ?? track.album.id}`);
        }),
        openTrackArtist: withTrack((track) => {
            const id = track.artist?.id || track.artists?.[0]?.id;
            if (id) navigate(`/artist/${id}`);
            else showNotification('This Song Has No Artist Page.');
        }),

        fullscreen: () => {
            if (isFullscreenOpen()) void closeFullscreen();
            else press('now-playing-fullscreen-btn');
        },
        queue: () => press('queue-btn'),
        lyrics: () => {
            const overlay = document.getElementById('fullscreen-cover-overlay');
            if (isFullscreenOpen() && UIRenderer.instance.toggleFullscreenLyrics(overlay)) return;
            press('toggle-lyrics-btn');
        },
        sidebar: () => press('sidebar-toggle'),
        visualizerNext: withVisualizer((presets) => presets.nextPreset()),
        visualizerPrev: withVisualizer((presets) => presets.prevPreset()),
        visualizerCycle: withVisualizer((presets) => presets.toggleCycle()),

        createPlaylist: () => press('create-playlist-btn'),
        addMusicFolder: () => UIRenderer.instance.addLocalFolder(),
        ...pageActions,
    };
}

/** Runs an action by name, for the command palette. */
export const runKeyboardAction = (name) => actions[name]();

/** Finds the action that a key event asks for. Text fields keep their keys, except for the command palette. */
export function getActionForEvent(event) {
    const [name] =
        Object.entries(keyboardShortcuts.getShortcuts()).find(([, shortcut]) => matchesShortcut(event, shortcut)) || [];
    if (!name) return null;
    if (name === 'commandPalette' && (event.ctrlKey || event.metaKey || event.altKey)) return name;
    if (event.target.closest('input, textarea, select, [contenteditable]')) return null;
    if (
        [' ', 'Enter'].includes(event.key) &&
        event.target.closest('button, a[href], [role="button"], [role="menuitem"]')
    ) {
        return null;
    }
    return hasOpenModal() ? null : name;
}

export function initializeKeyboardShortcuts(player, options) {
    actions = createKeyboardActions(player, options);
    closeFullscreenPlayer = options.closeFullscreen;
    document.addEventListener('keydown', (event) => {
        if (event.defaultPrevented || event.isComposing || !event.key) return;
        const name = getActionForEvent(event);
        // Ctrl and Shift alone select tracks. That is handled where tracks are clicked.
        if (!actions[name]) return;
        event.preventDefault();
        if (event.repeat && !REPEATING_ACTIONS.has(name)) return;
        void actions[name]();
    });
}
