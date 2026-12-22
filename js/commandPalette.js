import { debounce } from './scheduling.js';
import { escapeHtml, formatCount } from './text.js';
import { saveTracksToFavorites } from './favorites.js';
import { getShortcutKeys, showCustomizeShortcuts } from './shortcutDialogs.js';
import Fuse from 'fuse.js';
import { playTracks } from './collectionActions.js';
import { db } from './db.js';
import { goToPage, runKeyboardAction } from './keyboardActions.js';
import { matchesQuery } from './listSort.js';
import { localLibrary } from './localLibrary.js';
import { getPages } from './pageIndex.js';
import { navigate } from './navigation.js';
import { showNotification } from './notifications.js';
import { downloadTracks } from './downloads.js';
import { openEditProfile } from './profile.js';
import { authManager } from './accounts/auth.js';
import { visualizerSettings, downloadQualitySettings, keyboardShortcuts, STUDIO_DEFAULTS } from './storage.js';
import {
    SVG_SEARCH,
    SVG_HOUSE,
    SVG_LIBRARY,
    SVG_CLOCK,
    SVG_CALENDAR,
    SVG_SETTINGS,
    SVG_INFO,
    SVG_DOWNLOAD,
    SVG_HAND_HEART,
    SVG_PLAY,
    SVG_SKIP_FORWARD,
    SVG_SKIP_BACK,
    SVG_SHUFFLE,
    SVG_REPEAT,
    SVG_MUTE,
    SVG_VOLUME_1,
    SVG_HEART,
    SVG_LIST,
    SVG_TRASH,
    SVG_ALIGN_LEFT,
    SVG_MAXIMIZE,
    SVG_SPARKLES,
    SVG_MONITOR,
    SVG_MOON,
    SVG_SUN,
    SVG_PALETTE,
    SVG_STORE,
    SVG_SLIDERS,
    SVG_PLUS,
    SVG_FOLDER_PLUS,
    SVG_KEYBOARD,
    SVG_UPLOAD,
    SVG_USER,
    SVG_PENCIL,
    SVG_LOG_OUT,
    SVG_LOG_IN,
    SVG_MUSIC,
    SVG_DISC,
    SVG_MIC,
    SVG_RADIO,
    SVG_AUDIO_LINES,
    SVG_LIST_MUSIC,
} from './icons.js';
import { Player } from './player.js';
import { STUDIO_PRESETS } from './studioPanel.js';
import { UIRenderer } from './ui.js';

const ICON_SIZE = 16;

const ICONS = {
    search: SVG_SEARCH,
    house: SVG_HOUSE,
    library: SVG_LIBRARY,
    clock: SVG_CLOCK,
    calendar: SVG_CALENDAR,
    settings: SVG_SETTINGS,
    info: SVG_INFO,
    download: SVG_DOWNLOAD,
    handHeart: SVG_HAND_HEART,
    play: SVG_PLAY,
    skipForward: SVG_SKIP_FORWARD,
    skipBack: SVG_SKIP_BACK,
    shuffle: SVG_SHUFFLE,
    repeat: SVG_REPEAT,
    volumeX: SVG_MUTE,
    volume: SVG_VOLUME_1,
    heart: SVG_HEART,
    list: SVG_LIST,
    trash: SVG_TRASH,
    text: SVG_ALIGN_LEFT,
    maximize: SVG_MAXIMIZE,
    sparkles: SVG_SPARKLES,
    monitor: SVG_MONITOR,
    moon: SVG_MOON,
    sun: SVG_SUN,
    palette: SVG_PALETTE,
    store: SVG_STORE,
    sliders: SVG_SLIDERS,
    plus: SVG_PLUS,
    folderPlus: SVG_FOLDER_PLUS,
    keyboard: SVG_KEYBOARD,
    upload: SVG_UPLOAD,
    user: SVG_USER,
    pencil: SVG_PENCIL,
    logOut: SVG_LOG_OUT,
    logIn: SVG_LOG_IN,
    music: SVG_MUSIC,
    disc: SVG_DISC,
    mic: SVG_MIC,
    radio: SVG_RADIO,
    studio: SVG_AUDIO_LINES,
    listMusic: SVG_LIST_MUSIC,
};

const PLACEHOLDER = 'Search Pages, Actions, Music, or Settings';
/** Results per kind of music that is already in the library. */
const OWN_RESULTS = 3;

/** Listed under the pages before anything is typed. */
const DEFAULT_COMMANDS = new Set([
    'playPause',
    'nextTrack',
    'shuffle',
    'fullscreen',
    'queue',
    'lyrics',
    'studio',
    'shortcutsHelp',
    'sys-search-setting',
]);

/** Shortcuts that make no sense as a command, because they only work on what is on the screen. */
const WITHOUT_COMMAND = new Set(['commandPalette', 'escape', 'multiSelectToggle', 'multiSelectRange']);

/** Icons and search words of the commands that come from the shortcuts. */
const SHORTCUT_DETAILS = {
    search: { icon: 'search', keywords: ['find', 'music'] },
    shortcutsHelp: { keywords: ['keys', 'hotkeys', 'bindings', 'help', 'customize'] },
    playPause: { icon: 'play', keywords: ['toggle', 'resume', 'stop'] },
    seekForward: { icon: 'skipForward', keywords: ['seek', 'fast forward'] },
    seekBackward: { icon: 'skipBack', keywords: ['seek', 'rewind'] },
    nextTrack: { icon: 'skipForward', keywords: ['skip', 'forward', 'song'] },
    previousTrack: { icon: 'skipBack', keywords: ['back', 'song'] },
    volumeUp: { icon: 'volume', keywords: ['louder'] },
    volumeDown: { icon: 'volume', keywords: ['quieter', 'softer'] },
    mute: { icon: 'volumeX', keywords: ['sound', 'volume', 'silent'] },
    shuffle: { icon: 'shuffle', keywords: ['random'] },
    repeat: { icon: 'repeat', keywords: ['loop', 'cycle'] },
    infiniteRadio: { icon: 'radio', keywords: ['endless', 'mix', 'autoplay'] },
    sleepTimer: { icon: 'clock', keywords: ['stop', 'night'] },
    likeTrack: { icon: 'heart', keywords: ['like', 'favorite', 'love', 'heart', 'library'] },
    addToPlaylist: { icon: 'plus', keywords: ['save'] },
    downloadTrack: { icon: 'download', keywords: ['save'] },
    openTrackAlbum: { icon: 'disc', keywords: ['now playing'] },
    openTrackArtist: { icon: 'mic', keywords: ['now playing'] },
    studio: { icon: 'studio', keywords: ['pitch', 'speed', 'tempo', 'key', 'reverb', 'vocals', 'loop', 'balance'] },
    pitchDown: { icon: 'studio', keywords: ['key'] },
    pitchUp: { icon: 'studio', keywords: ['key'] },
    speedDown: { icon: 'studio', keywords: ['tempo'] },
    speedUp: { icon: 'studio', keywords: ['tempo'] },
    loopSection: { icon: 'repeat', keywords: ['ab', 'section'] },
    resetStudio: { icon: 'studio', keywords: ['normal', 'default'] },
    fullscreen: { icon: 'maximize', keywords: ['fullscreen', 'expand', 'immersive', 'cover'] },
    queue: { icon: 'list', keywords: ['up next'] },
    lyrics: { icon: 'text', keywords: ['words', 'karaoke'] },
    visualizerNext: { icon: 'sparkles', keywords: ['butterchurn'] },
    visualizerPrev: { icon: 'sparkles', keywords: ['butterchurn'] },
    visualizerCycle: { icon: 'sparkles', keywords: ['butterchurn'] },
    createPlaylist: { icon: 'plus', keywords: ['new', 'import'] },
    addMusicFolder: { icon: 'folderPlus', keywords: ['local', 'files', 'import', 'device', 'computer', 'offline'] },
};

/** Puts names that start with the text first, then names with a word that does. Equal items keep their order. */
function rankByName(items, query) {
    const text = query.toLowerCase();
    const getRank = ({ label }) => {
        const name = label.toLowerCase();
        if (name.startsWith(text)) return 0;
        return name.includes(` ${text}`) ? 1 : 2;
    };
    return [...items].sort((a, b) => getRank(a) - getRank(b));
}

class CommandPalette {
    constructor() {
        this.overlay = document.getElementById('command-palette-overlay');
        this.input = document.getElementById('command-palette-input');
        this.resultsContainer = document.getElementById('command-palette-results');
        this.button = document.getElementById('command-palette-btn');
        this.isOpen = false;
        this.selectedIndex = 0;
        this.flatItems = [];
        this.allSettings = [];
        this.musicSearchAbort = null;
        this.debouncedMusicSearch = debounce(this.searchMusic.bind(this), 300);
        this.commands = this.buildCommands();
        this.fuse = new Fuse(this.commands, {
            keys: [
                { name: 'label', weight: 0.6 },
                { name: 'keywords', weight: 0.3 },
                { name: 'group', weight: 0.1 },
            ],
            threshold: 0.3,
            ignoreLocation: true,
            includeScore: true,
        });

        this.init();
    }

    buildCommands() {
        return [
            ...getPages().map((page) => ({
                ...page,
                id: `page-${page.id}`,
                group: 'Go To',
                action: () => goToPage(page),
            })),
            ...this.getShortcutCommands(),
            ...STUDIO_PRESETS.map(({ id, label, values }) => ({
                id: `studio-${id}`,
                group: 'Studio Presets',
                icon: 'studio',
                label: `Studio: ${label}`,
                keywords: ['pitch', 'speed', 'preset', 'effect', ...Object.keys(values)],
                action: () => Player.instance.setStudioValues({ ...STUDIO_DEFAULTS, ...values }),
            })),

            {
                id: 'queue-wipe',
                group: 'Queue',
                icon: 'trash',
                label: 'Clear Queue',
                keywords: ['wipe', 'clear', 'empty', 'queue'],
                action: async () => {
                    Player.instance.wipeQueue();
                    this.notify('Queue Cleared');
                },
            },
            {
                id: 'queue-like-all',
                group: 'Queue',
                icon: 'heart',
                label: 'Save Queue to Library',
                keywords: ['like', 'all', 'queue', 'heart', 'favorite'],
                action: () => this.likeAllInQueue(),
            },
            {
                id: 'queue-download',
                group: 'Queue',
                icon: 'download',
                label: 'Download Queue',
                keywords: ['download', 'queue', 'save', 'all'],
                action: () => this.downloadQueue(),
            },

            {
                id: 'vis-toggle',
                group: 'View',
                icon: 'sparkles',
                label: 'Toggle Visualizer',
                keywords: ['visualizer', 'visual', 'animation', 'effects'],
                action: () => this.toggleVisualizer(),
            },
            {
                id: 'vis-butterchurn',
                group: 'View',
                icon: 'sparkles',
                label: 'Visualizer: Butterchurn',
                keywords: ['butterchurn', 'milkdrop', 'preset', 'visualizer'],
                action: () => this.setVisualizerPreset('butterchurn'),
            },
            {
                id: 'vis-kawarp',
                group: 'View',
                icon: 'sparkles',
                label: 'Visualizer: Kawarp',
                keywords: ['kawarp', 'preset', 'visualizer'],
                action: () => this.setVisualizerPreset('kawarp'),
            },
            {
                id: 'vis-lcd',
                group: 'View',
                icon: 'sparkles',
                label: 'Visualizer: LCD',
                keywords: ['lcd', 'preset', 'visualizer'],
                action: () => this.setVisualizerPreset('lcd'),
            },
            {
                id: 'vis-particles',
                group: 'View',
                icon: 'sparkles',
                label: 'Visualizer: Particles',
                keywords: ['particles', 'preset', 'visualizer'],
                action: () => this.setVisualizerPreset('particles'),
            },
            {
                id: 'vis-unknown',
                group: 'View',
                icon: 'sparkles',
                label: 'Visualizer: Unknown Pleasures',
                keywords: ['unknown pleasures', 'preset', 'visualizer', 'joy division'],
                action: () => this.setVisualizerPreset('unknown-pleasures'),
            },

            {
                id: 'theme-store',
                group: 'Theme',
                icon: 'store',
                label: 'Open Theme Store',
                keywords: ['theme', 'store', 'browse', 'community', 'custom'],
                action: () => {
                    document.getElementById('open-theme-store-btn')?.click();
                },
            },
            ...this.getThemeCommands(),

            {
                id: 'quality-low',
                group: 'Audio',
                icon: 'sliders',
                label: 'Quality: Low',
                keywords: ['quality', 'low', 'streaming', 'bitrate'],
                action: () => this.setQuality('LOW'),
            },
            {
                id: 'quality-high',
                group: 'Audio',
                icon: 'sliders',
                label: 'Quality: High',
                keywords: ['quality', 'high', 'streaming', 'bitrate'],
                action: () => this.setQuality('HIGH'),
            },
            {
                id: 'quality-lossless',
                group: 'Audio',
                icon: 'sliders',
                label: 'Quality: Lossless',
                keywords: ['quality', 'lossless', 'flac', 'cd', 'streaming'],
                action: () => this.setQuality('LOSSLESS'),
            },
            {
                id: 'sleep-15',
                group: 'Audio',
                icon: 'clock',
                label: 'Sleep Timer: 15 Minutes',
                keywords: ['sleep', 'timer', '15', 'minutes'],
                action: () => this.setSleepTimer(15),
            },
            {
                id: 'sleep-30',
                group: 'Audio',
                icon: 'clock',
                label: 'Sleep Timer: 30 Minutes',
                keywords: ['sleep', 'timer', '30', 'minutes'],
                action: () => this.setSleepTimer(30),
            },
            {
                id: 'sleep-60',
                group: 'Audio',
                icon: 'clock',
                label: 'Sleep Timer: 60 Minutes',
                keywords: ['sleep', 'timer', '60', 'minutes', 'hour'],
                action: () => this.setSleepTimer(60),
            },
            {
                id: 'sleep-120',
                group: 'Audio',
                icon: 'clock',
                label: 'Sleep Timer: 120 Minutes',
                keywords: ['sleep', 'timer', '120', 'minutes', 'hours'],
                action: () => this.setSleepTimer(120),
            },

            {
                id: 'lib-create-folder',
                group: 'Library',
                icon: 'folderPlus',
                label: 'Create Folder',
                keywords: ['create', 'new', 'folder', 'add', 'organize'],
                action: () => document.getElementById('create-folder-btn')?.click(),
            },

            {
                id: 'sys-cache',
                group: 'System',
                icon: 'trash',
                label: 'Clear Cache',
                keywords: ['cache', 'clear', 'reset', 'clean'],
                action: () => this.clearCache(),
            },
            {
                id: 'sys-export',
                group: 'System',
                icon: 'upload',
                label: 'Export Library',
                keywords: ['export', 'backup', 'data', 'save'],
                action: () => this.navigateToSetting({ tab: 'system', id: 'export-library-btn' }),
            },
            {
                id: 'sys-search-setting',
                group: 'System',
                icon: 'search',
                label: 'Search Settings',
                keywords: ['setting', 'find', 'search', 'preference', 'option', 'configure'],
                keepOpen: true,
                action: () => this.enterSettingsMode(),
            },

            {
                id: 'acc-profile',
                group: 'Account',
                icon: 'user',
                label: 'View Profile',
                keywords: ['profile', 'account', 'user', 'me'],
                action: () => {
                    document.getElementById('view-my-profile-btn')?.click();
                },
            },
            {
                id: 'acc-edit-profile',
                group: 'Account',
                icon: 'pencil',
                label: 'Edit Profile',
                keywords: ['edit', 'profile', 'username', 'avatar', 'display name'],
                action: async () => {
                    await openEditProfile();
                },
            },
            {
                id: 'acc-sign-out',
                group: 'Account',
                icon: 'logOut',
                label: 'Sign Out',
                keywords: ['sign out', 'log out', 'logout', 'disconnect'],
                action: async () => {
                    await authManager.signOut();
                },
            },
        ];
    }

    /** One command per keyboard shortcut, so everything with keys can be found by name as well. */
    getShortcutCommands() {
        const pages = new Set(getPages().map(({ shortcut }) => shortcut));
        return Object.entries(keyboardShortcuts.getDefaultShortcuts())
            .filter(([action]) => !pages.has(action) && !WITHOUT_COMMAND.has(action))
            .map(([action, { description, group }]) => ({
                id: action,
                group,
                icon: 'keyboard',
                label: description,
                shortcut: action,
                action: () => runKeyboardAction(action),
                ...SHORTCUT_DETAILS[action],
            }));
    }

    init() {
        this.button.addEventListener('click', () => this.open());
        document.getElementById('command-palette-shortcuts-btn').addEventListener('click', () => {
            this.close();
            showCustomizeShortcuts();
        });
        this.showKeys();
        window.addEventListener('shortcuts-changed', () => this.showKeys());

        this.input.addEventListener('input', () => this.handleInput());
        this.input.addEventListener('keydown', (e) => this.handleKeydown(e));

        this.overlay.addEventListener('click', (e) => {
            if (e.target === this.overlay) this.close();
        });

        this.cacheAllSettings();
    }

    toggle() {
        if (this.isOpen) this.close();
        else this.open();
    }

    /** Shows the current keys on the button, which people can change. */
    showKeys() {
        const keys = getShortcutKeys(keyboardShortcuts.getShortcuts().commandPalette);
        this.button.querySelector('.command-palette-btn-keys').innerHTML = keys
            .map((key) => `<kbd>${escapeHtml(key)}</kbd>`)
            .join('');
    }

    open() {
        this.isOpen = true;
        this.selectedIndex = 0;
        this.previousFocus = document.activeElement;
        this.settingsMode = false;
        this.overlay.style.display = 'flex';
        this.input.value = '';
        this.input.placeholder = PLACEHOLDER;
        this.input.focus();
        this.showDefaultCommands();
    }

    close() {
        if (!this.isOpen) return;
        this.isOpen = false;
        this.settingsMode = false;
        this.overlay.style.display = 'none';
        this.cancelMusicSearch();
        this.previousFocus?.focus({ preventScroll: true });
    }

    enterSettingsMode() {
        this.settingsMode = true;
        this.input.value = '';
        this.input.placeholder = 'Search Settings';
        this.input.focus();
        this.cacheAllSettings();
        this.renderSettingsResults('');
    }

    handleInput() {
        const query = this.input.value.trim();
        this.selectedIndex = 0;

        if (this.settingsMode) {
            this.renderSettingsResults(query);
            return;
        }

        if (!query) {
            this.cancelMusicSearch();
            this.showDefaultCommands();
            return;
        }

        this.searchCommands(query);
        this.debouncedMusicSearch(query);
    }

    handleKeydown(e) {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            this.selectedIndex = Math.min(this.selectedIndex + 1, this.flatItems.length - 1);
            this.updateSelection();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            this.selectedIndex = Math.max(this.selectedIndex - 1, 0);
            this.updateSelection();
        } else if (e.key === 'Enter') {
            e.preventDefault();
            this.executeSelected().catch(console.error);
        } else if (e.key === 'Escape') {
            if (this.settingsMode) {
                this.settingsMode = false;
                this.input.value = '';
                this.input.placeholder = PLACEHOLDER;
                this.showDefaultCommands();
            } else {
                this.close();
            }
        } else if (e.key === 'Backspace' && this.settingsMode && !this.input.value) {
            this.settingsMode = false;
            this.input.placeholder = PLACEHOLDER;
            this.showDefaultCommands();
        }
    }

    showDefaultCommands() {
        const isShown = ({ id, group, description }) =>
            (group === 'Go To' && description !== 'Settings') || DEFAULT_COMMANDS.has(id);
        this.renderGroups(this.groupBy(this.commands.filter(isShown), 'group'));
    }

    searchCommands(query) {
        const commands = rankByName(
            this.fuse.search(query).map(({ item }) => item),
            query
        ).slice(0, 12);
        const settings = this.settingsFuse
            .search(query)
            .slice(0, OWN_RESULTS)
            .map(({ item }) => this.toSettingItem(item, 'Settings'));
        this.renderGroups(this.groupBy([...commands, ...this.findOwnMusic(query), ...settings], 'group'));
        void this.showOwnPlaylists(query);
    }

    /** Albums, artists, and songs on this device. */
    findOwnMusic(query) {
        const { albums, artists, tracks } = localLibrary.search(query);
        const toItem = (item, path, description, icon) => ({
            group: 'On This Device',
            icon,
            image: item.cover || item.picture || item.album?.cover,
            label: item.title || item.name,
            description,
            action: () => navigate(path),
        });
        return [
            ...albums
                .slice(0, OWN_RESULTS)
                .map((album) => toItem(album, `/album/${album.id}`, `Album • ${album.artist.name}`, 'disc')),
            ...artists.slice(0, OWN_RESULTS).map((artist) => toItem(artist, `/artist/${artist.id}`, 'Artist', 'mic')),
            ...tracks.slice(0, OWN_RESULTS).map((track) => ({
                ...toItem(track, '', `${track.artist.name} • ${track.album.title}`, 'music'),
                action: () => playTracks([track]),
            })),
        ];
    }

    async showOwnPlaylists(query) {
        const playlists = (await db.getPlaylists()).filter((playlist) => matchesQuery(playlist, query));
        if (!playlists.length || !this.isOpen || this.settingsMode || this.input.value.trim() !== query) return;
        this.resultsContainer.querySelector('.cmdk-empty')?.remove();
        this.appendGroup(
            'Your Playlists',
            playlists.slice(0, OWN_RESULTS).map(({ id, name }) => ({
                icon: 'listMusic',
                label: name,
                action: () => navigate(`/userplaylist/${id}`),
            }))
        );
        this.updateSelection();
    }

    async searchMusic(query) {
        if (!query || query.length < 2) return;

        const api = UIRenderer.instance.api;
        if (!api) return;

        this.cancelMusicSearch();
        const controller = new AbortController();
        this.musicSearchAbort = controller;

        this.showMusicLoading();

        try {
            const results = await api.search(query, { limit: 4 });
            const tracks = results.tracks || { items: [] };
            const albums = results.albums || { items: [] };
            const artists = results.artists || { items: [] };

            if (controller.signal.aborted || !this.isOpen) return;

            const musicGroups = {};

            if (tracks?.items?.length) {
                musicGroups['Tracks'] = tracks.items.map((track) => ({
                    id: `track-${track.id}`,
                    group: 'Tracks',
                    icon: 'music',
                    image: api.getCoverUrl(track.album?.cover, 80),
                    label: track.title,
                    description: `${track.artist?.name || 'Unknown'} \u2022 ${track.album?.title || ''}`,
                    action: async () => {
                        Player.instance.setQueue([track], 0);
                        await Player.instance.playTrackFromQueue();
                    },
                }));
            }

            if (albums?.items?.length) {
                musicGroups['Albums'] = albums.items.map((album) => ({
                    id: `album-${album.id}`,
                    group: 'Albums',
                    icon: 'disc',
                    image: api.getCoverUrl(album.cover, 80),
                    label: album.title,
                    description: album.artist?.name || 'Unknown',
                    action: () => {
                        navigate(`/album/${album.id}`);
                    },
                }));
            }

            if (artists?.items?.length) {
                musicGroups['Artists'] = artists.items.map((artist) => ({
                    id: `artist-${artist.id}`,
                    group: 'Artists',
                    icon: 'mic',
                    image: api.getArtistPictureUrl(artist.picture, 80),
                    label: artist.name,
                    description: 'Artist',
                    action: () => {
                        navigate(`/artist/${artist.id}`);
                    },
                }));
            }

            if (Object.keys(musicGroups).length > 0) {
                this.appendMusicGroups(musicGroups);
            }

            this.removeMusicLoading();
        } catch (e) {
            if (e.name !== 'AbortError') {
                this.removeMusicLoading();
            }
        }
    }

    cancelMusicSearch() {
        if (this.musicSearchAbort) {
            this.musicSearchAbort.abort();
            this.musicSearchAbort = null;
        }
    }

    showMusicLoading() {
        this.removeMusicLoading();
        const loading = document.createElement('div');
        loading.className = 'cmdk-loading';
        loading.setAttribute('data-music-loading', '');
        loading.innerHTML = '<div class="cmdk-loading-spinner"></div>Searching Music…';
        this.resultsContainer.appendChild(loading);
    }

    removeMusicLoading() {
        this.resultsContainer.querySelector('[data-music-loading]')?.remove();
    }

    appendMusicGroups(musicGroups) {
        this.removeMusicLoading();
        this.resultsContainer.querySelector('.cmdk-empty')?.remove();
        this.resultsContainer.querySelectorAll('[data-music-group]').forEach((el) => el.remove());

        for (const [heading, items] of Object.entries(musicGroups)) {
            this.appendGroup(heading, items).setAttribute('data-music-group', '');
        }
    }

    appendGroup(heading, items) {
        const groupEl = document.createElement('div');
        groupEl.className = 'cmdk-group';
        const headingEl = document.createElement('div');
        headingEl.className = 'cmdk-group-heading';
        headingEl.textContent = heading;
        groupEl.append(headingEl);
        for (const item of items) {
            groupEl.append(this.createItemElement(item, this.flatItems.length));
            this.flatItems.push(item);
        }
        this.resultsContainer.append(groupEl);
        return groupEl;
    }

    groupBy(items, key) {
        const groups = {};
        for (const item of items) {
            const group = item[key] || 'Other';
            if (!groups[group]) groups[group] = [];
            groups[group].push(item);
        }
        return groups;
    }

    renderGroups(groups) {
        this.resultsContainer.innerHTML = '';
        this.flatItems = [];

        const groupEntries = Object.entries(groups);
        if (groupEntries.length === 0) {
            const query = this.input.value.trim();
            if (query) {
                const empty = document.createElement('div');
                empty.className = 'cmdk-empty';
                empty.textContent = 'No Commands Match That Search.';
                this.resultsContainer.appendChild(empty);
            }
            return;
        }

        for (const [heading, items] of groupEntries) {
            this.appendGroup(heading, items);
        }

        this.updateSelection();
    }

    createItemElement(item, index) {
        const el = document.createElement('div');
        el.className = 'cmdk-item';
        el.id = `cmdk-item-${index}`;
        el.setAttribute('role', 'option');
        el.setAttribute('data-index', index);
        el.setAttribute('aria-selected', index === this.selectedIndex ? 'true' : 'false');
        if (index === this.selectedIndex) el.setAttribute('data-selected', 'true');

        let iconHtml = '';
        if (item.image) {
            iconHtml = `<div class="cmdk-item-icon"><img referrerpolicy="no-referrer" src="${escapeHtml(item.image)}" crossorigin="anonymous" alt="" loading="lazy" /></div>`;
        } else {
            const icon = item.iconHTML || (typeof item.icon === 'function' ? item.icon : ICONS[item.icon])(ICON_SIZE);
            iconHtml = `<div class="cmdk-item-icon">${icon}</div>`;
        }

        let shortcutHtml = '';
        if (item.shortcut) {
            const keys = getShortcutKeys(keyboardShortcuts.getShortcuts()[item.shortcut]);
            shortcutHtml = `<div class="cmdk-item-shortcut">${keys.map((k) => `<kbd>${escapeHtml(k)}</kbd>`).join('')}</div>`;
        }

        const descHtml = item.description
            ? `<span class="cmdk-item-description">${escapeHtml(item.description)}</span>`
            : '';

        el.innerHTML = `${iconHtml}<div class="cmdk-item-content"><span class="cmdk-item-label">${escapeHtml(item.label)}</span>${descHtml}</div>${shortcutHtml}`;

        el.addEventListener('click', async () => {
            this.selectedIndex = index;
            await this.executeSelected();
        });

        el.addEventListener('mouseenter', () => {
            this.selectedIndex = index;
            this.updateSelection();
        });

        return el;
    }

    updateSelection() {
        const items = this.resultsContainer.querySelectorAll('.cmdk-item');
        items.forEach((item) => {
            const idx = parseInt(item.getAttribute('data-index'));
            if (idx === this.selectedIndex) {
                item.setAttribute('data-selected', 'true');
                item.setAttribute('aria-selected', 'true');
                item.scrollIntoView({ block: 'nearest' });
            } else {
                item.removeAttribute('data-selected');
                item.setAttribute('aria-selected', 'false');
            }
        });
        this.input.setAttribute('aria-activedescendant', `cmdk-item-${this.selectedIndex}`);
    }

    async executeSelected() {
        const item = this.flatItems[this.selectedIndex];
        if (!item || !item.action) return;

        // Closed first, so an action that opens a dialog keeps the focus there
        if (!item.keepOpen) this.close();
        try {
            await item.action();
        } catch (e) {
            console.error('Command palette action error:', e);
        }
    }

    renderSettingsResults(query) {
        if (this.allSettings.length === 0) this.cacheAllSettings();

        let results = this.allSettings;
        if (query) {
            results = this.settingsFuse.search(query).map((r) => r.item);
        }

        const items = results.map((setting) => this.toSettingItem(setting, `Settings \u2022 ${setting.tab}`));

        const groups = this.groupBy(items, 'group');
        this.renderGroups(groups);
    }

    toSettingItem(setting, group) {
        return {
            id: `setting-${setting.id}`,
            group,
            icon: 'settings',
            label: setting.label,
            description: setting.description,
            action: () => this.navigateToSetting(setting),
        };
    }

    cacheAllSettings() {
        const settingItems = document.querySelectorAll('#page-settings .setting-item');
        this.allSettings = Array.from(settingItems)
            .map((item) => {
                const labelEl = item.querySelector('.label');
                const descEl = item.querySelector('.description');
                const tabEl = item.closest('.settings-tab-content');

                const label = labelEl ? labelEl.textContent.trim() : '';
                const description = descEl ? descEl.textContent.trim() : '';
                const tab = tabEl ? tabEl.id.replace('settings-tab-', '') : '';

                if (!item.id) {
                    const inputEl = item.querySelector('input[id], select[id], button[id]');
                    item.id = inputEl
                        ? `setting-item-for-${inputEl.id}`
                        : `setting-item-${Math.random().toString(36).substr(2, 9)}`;
                }

                return { id: item.id, label, description, tab };
            })
            .filter((s) => s.label);

        this.settingsFuse = new Fuse(this.allSettings, {
            keys: ['label', 'description'],
            includeScore: true,
            threshold: 0.4,
            ignoreLocation: true,
        });
    }

    async navigateToSetting(setting) {
        navigate('/settings');

        await new Promise((resolve) => setTimeout(resolve, 100));

        const tabButton = document.querySelector(`.settings-tab[data-tab="${setting.tab}"]`);
        if (tabButton && !tabButton.classList.contains('active')) {
            tabButton.click();
        }

        await new Promise((resolve) => setTimeout(resolve, 50));

        const settingElement = document.getElementById(setting.id);
        if (settingElement) {
            settingElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
            settingElement.classList.add('is-highlighted');
            setTimeout(() => settingElement.classList.remove('is-highlighted'), 2000);
        }
    }

    /** One command per button and switch of the theme settings, so both always offer the same choices. */
    getThemeCommands() {
        const options = [...document.querySelectorAll('#theme-picker .theme-option')].map((option) => {
            const kind = 'look' in option.dataset ? 'Look' : 'Theme';
            const name = option.textContent.trim();
            return {
                id: `${kind.toLowerCase()}-${option.dataset.theme}`,
                group: 'Theme',
                icon: 'palette',
                label: `${kind}: ${name}`,
                keywords: ['theme', 'look', 'color', name.toLowerCase()],
                action: () => option.click(),
            };
        });
        const switches = [
            ['rounded-corners-toggle', 'Toggle Rounded Corners', ['corners', 'round', 'square', 'edges']],
            ['mono-artwork-toggle', 'Toggle Black and White Artwork', ['artwork', 'covers', 'grayscale', 'color']],
            ['liquid-glass-toggle', 'Toggle Liquid Glass', ['glass', 'liquid', 'blur', 'transparent', 'ios']],
        ].map(([id, label, keywords]) => ({
            id,
            group: 'Theme',
            icon: 'palette',
            label,
            keywords: ['theme', ...keywords],
            action: () => document.getElementById(id).click(),
        }));
        return [...options, ...switches];
    }

    async toggleVisualizer() {
        const current = visualizerSettings.isEnabled();
        visualizerSettings.setEnabled(!current);
        this.notify(`Visualizer ${current ? 'Off' : 'On'}`);

        const overlay = document.getElementById('fullscreen-cover-overlay');
        if (overlay && getComputedStyle(overlay).display !== 'none') {
            UIRenderer.instance.closeFullscreenCover();
        }
    }

    async setVisualizerPreset(preset) {
        visualizerSettings.setPreset(preset);
        if (UIRenderer.instance.visualizer) {
            UIRenderer.instance.visualizer.setPreset(preset);
        }
    }

    async setQuality(quality) {
        const qualityNames = { LOW: 'Low', HIGH: 'High', LOSSLESS: 'Lossless' };

        if (Player.instance) {
            Player.instance.setQuality(quality);
            localStorage.setItem('playback-quality', quality);
            const streamingSelect = document.getElementById('streaming-quality-setting');
            if (streamingSelect) streamingSelect.value = quality;
        }

        downloadQualitySettings.setQuality(quality);
        const downloadSelect = document.getElementById('download-quality-setting');
        if (downloadSelect) downloadSelect.value = quality;

        this.notify(`Quality Set to ${qualityNames[quality] || quality}`);
    }

    async setSleepTimer(minutes) {
        if (Player.instance) {
            Player.instance.setSleepTimer(minutes);
            this.notify(`Sleep Timer Set for ${minutes} Minutes`);
        }
    }

    async likeAllInQueue() {
        const queue = Player.instance.getCurrentQueue();
        if (queue.length === 0) {
            this.notify('The Queue Is Empty');
            return;
        }
        const added = await saveTracksToFavorites(queue);
        this.notify(added ? `Saved ${formatCount(added, 'Track')} to Library` : 'Every Track Is Already Saved');
    }

    async downloadQueue() {
        const player = Player.instance;
        const ui = UIRenderer.instance;
        if (!player || !ui) return;

        const queue = player.getCurrentQueue();
        if (queue.length === 0) {
            this.notify('The Queue Is Empty');
            return;
        }

        await downloadTracks(queue, ui.api, downloadQualitySettings.getQuality(), ui.lyricsManager);
    }

    async clearCache() {
        const api = UIRenderer.instance.api;
        if (api) {
            await api.clearCache();
            this.notify('Cache Cleared');
        }
    }

    notify(message) {
        showNotification(message);
    }
}

export const commandPalette = new CommandPalette();
