import { readBoolStorage, writeBoolStorage } from './storageAccess.js';

export const settingsUiState = {
    ACTIVE_TAB_KEY: 'settings-active-tab',

    getActiveTab() {
        try {
            return localStorage.getItem(this.ACTIVE_TAB_KEY) || 'appearance';
        } catch {
            return 'appearance';
        }
    },

    setActiveTab(tab) {
        localStorage.setItem(this.ACTIVE_TAB_KEY, tab);
    },
};

export const sidebarSettings = {
    STORAGE_KEY: 'monochrome-sidebar-collapsed',

    isCollapsed() {
        try {
            return localStorage.getItem(this.STORAGE_KEY) === 'true';
        } catch {
            return false;
        }
    },

    setCollapsed(collapsed) {
        localStorage.setItem(this.STORAGE_KEY, collapsed ? 'true' : 'false');
    },
};

export const homePageSettings = {
    SHOW_RECOMMENDED_SONGS_KEY: 'home-show-recommended-songs',
    SHOW_RECOMMENDED_ALBUMS_KEY: 'home-show-recommended-albums',
    SHOW_RECOMMENDED_ARTISTS_KEY: 'home-show-recommended-artists',
    SHOW_JUMP_BACK_IN_KEY: 'home-show-jump-back-in',
    SHOW_NEW_MUSIC_KEY: 'home-show-new-music',

    shouldShowNewMusic() {
        return readBoolStorage(this.SHOW_NEW_MUSIC_KEY, true);
    },

    setShowNewMusic(enabled) {
        writeBoolStorage(this.SHOW_NEW_MUSIC_KEY, enabled);
    },

    shouldShowRecommendedSongs() {
        try {
            const val = localStorage.getItem(this.SHOW_RECOMMENDED_SONGS_KEY);
            return val === null ? true : val === 'true';
        } catch {
            return true;
        }
    },

    setShowRecommendedSongs(enabled) {
        localStorage.setItem(this.SHOW_RECOMMENDED_SONGS_KEY, enabled ? 'true' : 'false');
    },

    shouldShowRecommendedAlbums() {
        try {
            const val = localStorage.getItem(this.SHOW_RECOMMENDED_ALBUMS_KEY);
            return val === null ? true : val === 'true';
        } catch {
            return true;
        }
    },

    setShowRecommendedAlbums(enabled) {
        localStorage.setItem(this.SHOW_RECOMMENDED_ALBUMS_KEY, enabled ? 'true' : 'false');
    },

    shouldShowRecommendedArtists() {
        try {
            const val = localStorage.getItem(this.SHOW_RECOMMENDED_ARTISTS_KEY);
            return val === null ? true : val === 'true';
        } catch {
            return true;
        }
    },

    setShowRecommendedArtists(enabled) {
        localStorage.setItem(this.SHOW_RECOMMENDED_ARTISTS_KEY, enabled ? 'true' : 'false');
    },

    shouldShowJumpBackIn() {
        try {
            const val = localStorage.getItem(this.SHOW_JUMP_BACK_IN_KEY);
            return val === null ? true : val === 'true';
        } catch {
            return true;
        }
    },

    setShowJumpBackIn(enabled) {
        localStorage.setItem(this.SHOW_JUMP_BACK_IN_KEY, enabled ? 'true' : 'false');
    },

    SHOW_EDITORS_PICKS_KEY: 'home-show-editors-picks',

    shouldShowEditorsPicks() {
        try {
            const val = localStorage.getItem(this.SHOW_EDITORS_PICKS_KEY);
            return val === null ? true : val === 'true';
        } catch {
            return true;
        }
    },

    setShowEditorsPicks(enabled) {
        localStorage.setItem(this.SHOW_EDITORS_PICKS_KEY, enabled ? 'true' : 'false');
    },

    SHUFFLE_EDITORS_PICKS_KEY: 'home-shuffle-editors-picks',

    shouldShuffleEditorsPicks() {
        try {
            const val = localStorage.getItem(this.SHUFFLE_EDITORS_PICKS_KEY);
            return val === null ? true : val === 'true';
        } catch {
            return true;
        }
    },

    setShuffleEditorsPicks(enabled) {
        localStorage.setItem(this.SHUFFLE_EDITORS_PICKS_KEY, enabled ? 'true' : 'false');
    },

    EDITORS_PICKS_SOURCE_KEY: 'home-editors-picks-source',

    getEditorsPicksSource() {
        try {
            return localStorage.getItem(this.EDITORS_PICKS_SOURCE_KEY) || 'current';
        } catch {
            return 'current';
        }
    },

    setEditorsPicksSource(source) {
        localStorage.setItem(this.EDITORS_PICKS_SOURCE_KEY, source);
    },
};

/** Sidebar links people can hide and reorder. Settings is not hideable, so nobody can lock themselves out of it. */
export const sidebarSectionSettings = {
    ORDER_KEY: 'sidebar-menu-order',
    SECTIONS: [
        { id: 'sidebar-nav-home', group: 'browse', label: 'Home', key: 'sidebar-show-home' },
        { id: 'sidebar-nav-podcasts', group: 'browse', label: 'Podcasts', key: 'sidebar-show-podcasts' },
        { id: 'sidebar-nav-unreleased', group: 'browse', label: 'Unreleased', key: 'sidebar-show-unreleased' },
        { id: 'sidebar-nav-party', group: 'browse', label: 'Parties', key: 'sidebar-show-party' },
        { id: 'sidebar-nav-library', group: 'music', label: 'Library', key: 'sidebar-show-library' },
        { id: 'sidebar-nav-recent', group: 'music', label: 'Recently Played', key: 'sidebar-show-recent' },
        { id: 'sidebar-nav-settings', group: 'app', label: 'Settings', key: null },
        { id: 'sidebar-nav-about', group: 'app', label: 'About', key: 'sidebar-show-about' },
    ],

    isVisible({ key }) {
        return !key || readBoolStorage(key, true);
    },

    setVisible({ key }, visible) {
        if (key) writeBoolStorage(key, visible);
    },

    /** Returns every section in the saved order, grouped the way the sidebar shows them. */
    getSections() {
        let order = [];
        try {
            const stored = JSON.parse(localStorage.getItem(this.ORDER_KEY));
            if (Array.isArray(stored)) order = stored;
        } catch {
            // An unreadable order falls back to the default one
        }
        const groups = [...new Set(this.SECTIONS.map(({ group }) => group))];
        const rank = (section) => {
            const index = order.indexOf(section.id);
            return index === -1 ? order.length + this.SECTIONS.indexOf(section) : index;
        };
        return [...this.SECTIONS].sort(
            (a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || rank(a) - rank(b)
        );
    },

    /** Swaps a section with its neighbour. Sections never leave their group. */
    move(id, offset) {
        const sections = this.getSections();
        const index = sections.findIndex((section) => section.id === id);
        const neighbour = sections[index + offset];
        if (index === -1 || neighbour?.group !== sections[index].group) return false;
        [sections[index], sections[index + offset]] = [neighbour, sections[index]];
        localStorage.setItem(this.ORDER_KEY, JSON.stringify(sections.map((section) => section.id)));
        return true;
    },

    apply() {
        for (const section of this.getSections()) {
            const item = document.getElementById(section.id);
            if (!item) continue;
            item.hidden = !this.isVisible(section);
            item.parentElement.append(item);
        }
    },
};

export const modalSettings = {
    STORAGE_KEY: 'close-modals-on-navigation',
    INTERCEPT_BACK_KEY: 'intercept-back-to-close-modals',

    shouldCloseOnNavigation() {
        try {
            const saved = localStorage.getItem(this.STORAGE_KEY);
            if (saved === null) {
                return false;
            }
            return saved === 'true';
        } catch {
            return false;
        }
    },

    setCloseOnNavigation(enabled) {
        localStorage.setItem(this.STORAGE_KEY, enabled ? 'true' : 'false');
    },

    shouldInterceptBackToClose() {
        try {
            const saved = localStorage.getItem(this.INTERCEPT_BACK_KEY);
            if (saved === null) {
                return false;
            }
            return saved === 'true';
        } catch {
            return false;
        }
    },

    setInterceptBackToClose(enabled) {
        localStorage.setItem(this.INTERCEPT_BACK_KEY, enabled ? 'true' : 'false');
    },
};

const shortcut = (group, description, key, modifiers = {}) => ({
    key,
    shift: false,
    ctrl: false,
    alt: false,
    ...modifiers,
    description,
    group,
});

const hasSameKeys = (a, b) =>
    Boolean(a?.key && b?.key) &&
    a.key.toLowerCase() === b.key.toLowerCase() &&
    ['shift', 'ctrl', 'alt'].every((modifier) => Boolean(a[modifier]) === Boolean(b[modifier]));

export const keyboardShortcuts = {
    STORAGE_KEY: 'keyboard-shortcuts',

    /** Shown under these headings, in this order. */
    DEFAULT_SHORTCUTS: {
        commandPalette: shortcut('General', 'Jump to a Page or Action', 'k', { ctrl: true }),
        search: shortcut('General', 'Focus Search', '/'),
        shortcutsHelp: shortcut('General', 'Show Keyboard Shortcuts', '?'),
        escape: shortcut('General', 'Close the Top Panel or Full Screen', 'escape'),
        playPause: shortcut('Playback', 'Play / Pause', ' '),
        seekForward: shortcut('Playback', 'Skip Forward', 'arrowright'),
        seekBackward: shortcut('Playback', 'Skip Back', 'arrowleft'),
        nextTrack: shortcut('Playback', 'Next Track', 'arrowright', { shift: true }),
        previousTrack: shortcut('Playback', 'Previous Track', 'arrowleft', { shift: true }),
        volumeUp: shortcut('Playback', 'Volume Up', 'arrowup'),
        volumeDown: shortcut('Playback', 'Volume Down', 'arrowdown'),
        mute: shortcut('Playback', 'Mute / Unmute', 'm'),
        shuffle: shortcut('Playback', 'Toggle Shuffle', 's'),
        repeat: shortcut('Playback', 'Toggle Repeat', 'r'),
        infiniteRadio: shortcut('Playback', 'Start Infinite Radio', 'i'),
        sleepTimer: shortcut('Playback', 'Open Sleep Timer', 't'),
        likeTrack: shortcut('Current Song', 'Save or Remove Current Song', 'h'),
        addToPlaylist: shortcut('Current Song', 'Add Current Song to Playlist', 'p'),
        downloadTrack: shortcut('Current Song', 'Download Current Song', 'd'),
        openTrackAlbum: shortcut('Current Song', 'Go to Current Album', 'a'),
        openTrackArtist: shortcut('Current Song', 'Go to Current Artist', 'a', { shift: true }),
        studio: shortcut('Studio', 'Open Studio', 'e'),
        pitchDown: shortcut('Studio', 'Lower Pitch', ','),
        pitchUp: shortcut('Studio', 'Raise Pitch', '.'),
        speedDown: shortcut('Studio', 'Slow Down', '-'),
        speedUp: shortcut('Studio', 'Speed Up', '='),
        loopSection: shortcut('Studio', 'Mark or Clear a Loop', 'b'),
        resetStudio: shortcut('Studio', 'Reset Studio', 'e', { shift: true }),
        fullscreen: shortcut('View', 'Toggle Full Screen', 'f'),
        queue: shortcut('View', 'Open Queue', 'q'),
        lyrics: shortcut('View', 'Toggle Lyrics', 'l'),
        sidebar: shortcut('View', 'Collapse or Expand Sidebar', 'c'),
        visualizerNext: shortcut('View', 'Next Visualizer Preset', ']'),
        visualizerPrev: shortcut('View', 'Previous Visualizer Preset', '['),
        visualizerCycle: shortcut('View', 'Toggle Visualizer Auto-Cycle', '\\'),
        openHome: shortcut('Go To', 'Home', '1'),
        openSearch: shortcut('Go To', 'Search and Genres', '2'),
        openPlaylists: shortcut('Go To', 'Playlists', '3'),
        openLikedSongs: shortcut('Go To', 'Liked Songs', '4'),
        openAlbums: shortcut('Go To', 'Saved Albums', '5'),
        openArtists: shortcut('Go To', 'Saved Artists', '6'),
        openLocalFiles: shortcut('Go To', 'Local Files', '7'),
        openRecent: shortcut('Go To', 'Recently Played', '8'),
        openStats: shortcut('Go To', 'Listening Stats', '9'),
        openSettings: shortcut('Go To', 'Settings', '0'),
        openPodcasts: shortcut('Go To', 'Podcasts', 'p', { shift: true }),
        openUnreleased: shortcut('Go To', 'Unreleased', 'u', { shift: true }),
        openParties: shortcut('Go To', 'Parties', 'y', { shift: true }),
        openAccount: shortcut('Go To', 'Account', 'c', { shift: true }),
        createPlaylist: shortcut('Library', 'Create Playlist', 'n'),
        addMusicFolder: shortcut('Library', 'Add Music Folder', 'f', { shift: true }),
        multiSelectToggle: shortcut('Library', 'Toggle Track Selection (Individual)', 'control', { ctrl: true }),
        multiSelectRange: shortcut('Library', 'Select Track Range', 'shift', { shift: true }),
    },

    getShortcuts() {
        try {
            const saved = JSON.parse(localStorage.getItem(this.STORAGE_KEY));
            if (saved && typeof saved === 'object') {
                const shortcuts = { ...this.getDefaultShortcuts(), ...saved };
                // Sets saved before a shortcut existed still get its default, unless they use those keys already
                for (const [action, binding] of Object.entries(this.DEFAULT_SHORTCUTS)) {
                    if (!(action in saved) && Object.values(saved).some((other) => hasSameKeys(other, binding))) {
                        shortcuts[action] = { ...binding, key: null };
                    }
                }
                return shortcuts;
            }
        } catch (e) {
            console.warn('Failed to load keyboard shortcuts:', e);
        }
        return this.getDefaultShortcuts();
    },

    getDefaultShortcuts() {
        return { ...this.DEFAULT_SHORTCUTS };
    },

    /**
     * Saves the keys of an action. Another action with the same keys loses them.
     *
     * @returns {string[]} Descriptions of the actions that lost their keys
     */
    setShortcut(action, keys) {
        const shortcuts = this.getShortcuts();
        shortcuts[action] = { ...this.DEFAULT_SHORTCUTS[action], ...keys };
        const displaced = Object.keys(this.DEFAULT_SHORTCUTS).filter(
            (other) => other !== action && hasSameKeys(shortcuts[other], shortcuts[action])
        );
        for (const other of displaced) shortcuts[other] = { ...shortcuts[other], key: null };
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(shortcuts));
        return displaced.map((other) => this.DEFAULT_SHORTCUTS[other].description);
    },

    resetShortcuts() {
        localStorage.removeItem(this.STORAGE_KEY);
    },

    getShortcutForAction(action) {
        const shortcuts = this.getShortcuts();
        return shortcuts[action] || this.DEFAULT_SHORTCUTS[action];
    },
};
