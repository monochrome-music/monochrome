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

export const keyboardShortcuts = {
    STORAGE_KEY: 'keyboard-shortcuts',

    DEFAULT_SHORTCUTS: {
        playPause: { key: ' ', shift: false, ctrl: false, alt: false, description: 'Play / Pause' },
        seekForward: { key: 'arrowright', shift: false, ctrl: false, alt: false, description: 'Skip Forward' },
        seekBackward: { key: 'arrowleft', shift: false, ctrl: false, alt: false, description: 'Skip Back' },
        nextTrack: { key: 'arrowright', shift: true, ctrl: false, alt: false, description: 'Next Track' },
        previousTrack: { key: 'arrowleft', shift: true, ctrl: false, alt: false, description: 'Previous Track' },
        volumeUp: { key: 'arrowup', shift: false, ctrl: false, alt: false, description: 'Volume Up' },
        volumeDown: { key: 'arrowdown', shift: false, ctrl: false, alt: false, description: 'Volume Down' },
        mute: { key: 'm', shift: false, ctrl: false, alt: false, description: 'Mute / Unmute' },
        shuffle: { key: 's', shift: false, ctrl: false, alt: false, description: 'Toggle Shuffle' },
        repeat: { key: 'r', shift: false, ctrl: false, alt: false, description: 'Toggle Repeat' },
        queue: { key: 'q', shift: false, ctrl: false, alt: false, description: 'Open Queue' },
        lyrics: { key: 'l', shift: false, ctrl: false, alt: false, description: 'Toggle Lyrics' },
        studio: { key: 'e', shift: false, ctrl: false, alt: false, description: 'Open Studio' },
        pitchDown: { key: ',', shift: false, ctrl: false, alt: false, description: 'Lower Pitch' },
        pitchUp: { key: '.', shift: false, ctrl: false, alt: false, description: 'Raise Pitch' },
        speedDown: { key: '-', shift: false, ctrl: false, alt: false, description: 'Slow Down' },
        speedUp: { key: '=', shift: false, ctrl: false, alt: false, description: 'Speed Up' },
        loopSection: { key: 'b', shift: false, ctrl: false, alt: false, description: 'Mark or Clear a Loop' },
        search: { key: '/', shift: false, ctrl: false, alt: false, description: 'Focus Search' },
        escape: {
            key: 'escape',
            shift: false,
            ctrl: false,
            alt: false,
            description: 'Close the Top Panel or Full Screen',
        },
        visualizerNext: { key: ']', shift: false, ctrl: false, alt: false, description: 'Next Visualizer Preset' },
        visualizerPrev: { key: '[', shift: false, ctrl: false, alt: false, description: 'Previous Visualizer Preset' },
        visualizerCycle: {
            key: '\\',
            shift: false,
            ctrl: false,
            alt: false,
            description: 'Toggle Visualizer Auto-Cycle',
        },
        multiSelectToggle: {
            key: 'control',
            shift: false,
            ctrl: true,
            alt: false,
            description: 'Toggle Track Selection (Individual)',
        },
        multiSelectRange: { key: 'shift', shift: true, ctrl: false, alt: false, description: 'Select Track Range' },
    },

    getShortcuts() {
        try {
            const saved = localStorage.getItem(this.STORAGE_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
                    // Saved sets made before a shortcut existed still get its default
                    return { ...this.getDefaultShortcuts(), ...parsed };
                }
            }
        } catch (e) {
            console.warn('Failed to load keyboard shortcuts:', e);
        }
        return this.getDefaultShortcuts();
    },

    getDefaultShortcuts() {
        return { ...this.DEFAULT_SHORTCUTS };
    },

    setShortcut(action, shortcut) {
        const shortcuts = this.getShortcuts();
        const defaults = this.DEFAULT_SHORTCUTS;
        shortcuts[action] = {
            ...(defaults[action] || {}),
            ...shortcut,
        };
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(shortcuts));
    },

    resetShortcuts() {
        localStorage.removeItem(this.STORAGE_KEY);
    },

    getShortcutForAction(action) {
        const shortcuts = this.getShortcuts();
        return shortcuts[action] || this.DEFAULT_SHORTCUTS[action];
    },
};
