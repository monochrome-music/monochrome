//js/app.js
import './sentry.js';
import { hapticLight } from './haptics.js';
import { MusicAPI } from './music-api.js';
import { initPrefetch } from './prefetch.js';
import {
    apiSettings,
    themeManager,
    nowPlayingSettings,
    fullscreenCoverClickSettings,
    sidebarSettings,
    sidebarSectionSettings,
    pwaUpdateSettings,
    modalSettings,
    keyboardShortcuts,
} from './storage.js';
import { UIRenderer } from './ui.js';
import { Player } from './player.js';
import { MultiScrobbler } from './multi-scrobbler.js';
import { LyricsManager, openLyricsPanel, clearLyricsPanelSync } from './lyrics.js';
import { createRouter, updateTabTitle, navigate } from './router.js';
import { initializePlayerEvents, initializeTrackInteractions, handleTrackAction } from './events.js';
import { initializeUIInteractions, updateLocalFilesSupportUI } from './ui-interactions.js';
import { debounce, escapeHtml, formatCount, normalizeQualityToken } from './utils.js';
import { sanitizeHttpUrl } from './security.js';
import { uploadMediaImage } from './mediaUpload.js';
import { sidePanelManager } from './side-panel.js';
import { db } from './db.js';
import { showNotification } from './notifications.js';
import { syncManager } from './accounts/pocketbase.js';
import { authManager } from './accounts/auth.js';
import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';
import './profile.js';
import { ThemeStore } from './themeStore.js';
import './commandPalette.js';
import { closeAllModals, hasOpenModal, initModals } from './modal.js';
import { initCustomControls, showAlertDialog, showConfirmDialog } from './ui/components/index.js';
import { initTracker } from './tracker.js';
import { initAnalytics } from './analytics.js';
import { initializeCollectionActions } from './collectionActions.js';
import { openPlaylistEditor, selectImportType } from './playlistDialogs.js';
import { importSelectedPlaylistFile, showMissingTracks } from './playlistImport.js';
import { showCustomizeShortcuts } from './shortcutDialogs.js';
import { modernSettings } from './ModernSettings.js';
import { SVG_CLOSE, SVG_LEFT_ARROW, SVG_PLAY, SVG_RIGHT_ARROW } from './icons.js';

// Any cover image that fails to load falls back to the placeholder once (covers set from JS have no inline onerror).
document.addEventListener(
    'error',
    (e) => {
        const img = e.target;
        const fallback = '/images/cover_placeholder.svg';
        if (!(img instanceof HTMLImageElement) || img.getAttribute('src') === fallback) return;
        if (!/cover|card-image|artwork/i.test(img.className)) return;
        img.src = fallback;
    },
    true
);

document.addEventListener(
    'animationstart',
    (e) => {
        if (!/spin|skeleton|shimmer|progress-loading|pulse/.test(e.animationName)) return;
        for (const anim of e.target.getAnimations()) {
            if (
                anim instanceof CSSAnimation &&
                anim.animationName === e.animationName &&
                anim.playState === 'running' &&
                anim.effect?.getTiming().iterations === Infinity
            ) {
                anim.startTime = 0;
            }
        }
    },
    true
);

// Capture real iOS state before spoofing (needed for background audio)
if (typeof window !== 'undefined') {
    const _ua = navigator.userAgent.toLowerCase();
    // Spoof User-Agent to bypass Google's embedded browser check
    Object.defineProperty(navigator, 'userAgent', {
        get: function () {
            return 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
        },
    });

    // analytics
    const plausibleScript = document.createElement('script');
    plausibleScript.async = true;
    plausibleScript.src = 'https://plausible.canine.tools/js/pa-dCMvQpiD1-AJmi8o3xviO.js';
    document.head.appendChild(plausibleScript);

    window.plausible =
        window.plausible ||
        function () {
            (window.plausible.q = window.plausible.q || []).push(arguments);
        };
    window.plausible.init =
        window.plausible.init ||
        function (i) {
            window.plausible.o = i || {};
        };
    window.plausible.init();
}

// Lazy-loaded modules
let settingsModule = null;
let metadataModule = null;

async function loadSettingsModule() {
    if (!settingsModule) {
        settingsModule = await import('./settings.js');
    }
    return settingsModule;
}

let contributorsLoaded = false;

async function fetchcontributors() {
    if (contributorsLoaded) return;
    contributorsLoaded = true;
    try {
        const response = await fetch('https://apiv2.monochrome.st/default/contributors');
        if (!response.ok) {
            contributorsLoaded = false;
            return;
        }
        const data1 = await response.json();
        if (!Array.isArray(data1)) {
            contributorsLoaded = false;
            return;
        }

        let data = data1.filter(
            (user) => user.type !== 'Bot' && user.login !== 'edidealt' && user.login !== 'satanyahoo'
        );

        const edideaur = data.find((user) => user.login === 'edideaur');
        if (edideaur) {
            edideaur.contributions += data1.find((u) => u.login === 'edidealt')?.contributions || 0;
            edideaur.contributions += data1.find((u) => u.login === 'satanyahoo')?.contributions || 0;
            edideaur.contributions += 300;
        }

        data.sort((a, b) => b.contributions - a.contributions);

        const con = document.querySelector('.about-contributors');
        if (!con) return;

        data.forEach((user) => {
            const safeLogin = escapeHtml(String(user.login || ''));
            const safeAvatarUrl = sanitizeHttpUrl(user.avatar_url);
            const avatarSrc = safeAvatarUrl ? `${safeAvatarUrl}&s=50` : '/images/user_placeholder.svg';
            const link = document.createElement('a');
            link.className = 'contributor';
            link.href = `https://github.com/${encodeURIComponent(user.login)}`;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.innerHTML = `
                <img crossorigin="anonymous" referrerpolicy="no-referrer" src="${escapeHtml(avatarSrc)}" alt="" width="40" height="40" loading="lazy">
                <span class="contributor-name">${safeLogin}</span>
                <span class="contributor-count">${formatCount(user.contributions ?? 0, 'Contribution')}</span>
            `;
            con.appendChild(link);
        });
    } catch (error) {
        console.warn('Failed to load contributors:', error);
        contributorsLoaded = false;
        document.querySelector('.about-contributors-failed').hidden = false;
    }
}

async function loadMetadataModule() {
    if (!metadataModule) {
        metadataModule = await import('./metadata.js');
    }
    return metadataModule;
}

function initializeKeyboardShortcuts(player, _audioPlayer) {
    const keyActionMap = {
        playPause: () => {
            player.handlePlayPause();
        },
        seekForward: () => {
            player.seekForward(10);
        },
        seekBackward: () => {
            player.seekBackward(10);
        },
        nextTrack: () => {
            player.playNext();
        },
        previousTrack: () => {
            player.playPrev();
        },
        volumeUp: () => {
            player.setVolume(player.userVolume + 0.1);
        },
        volumeDown: () => {
            player.setVolume(player.userVolume - 0.1);
        },
        mute: () => {
            const el = player.activeElement;
            el.muted = !el.muted;
        },
        shuffle: () => {
            document.getElementById('shuffle-btn')?.click();
        },
        repeat: () => {
            document.getElementById('repeat-btn')?.click();
        },
        queue: () => {
            document.getElementById('queue-btn')?.click();
        },
        lyrics: () => {
            const overlay = document.getElementById('fullscreen-cover-overlay');
            const isFullscreenOpen = overlay && getComputedStyle(overlay).display !== 'none';

            if (isFullscreenOpen && UIRenderer.instance?.toggleFullscreenLyrics(overlay)) {
                return;
            }

            document.getElementById('toggle-lyrics-btn')?.click();
        },
        search: () => {
            document.getElementById('search-input')?.focus();
        },
        escape: () => {
            // Closes the topmost layer only: a side panel first, then the full-screen player
            if (sidePanelManager.currentView) {
                sidePanelManager.close();
                clearLyricsPanelSync(player.activeElement, sidePanelManager.panel);
                return;
            }
            const overlay = document.getElementById('fullscreen-cover-overlay');
            if (getComputedStyle(overlay).display !== 'none') void closeFullscreenOverlay();
        },
        visualizerNext: () => {
            if (UIRenderer.instance.visualizer?.presets?.['butterchurn']) {
                UIRenderer.instance.visualizer.presets['butterchurn'].nextPreset();
            }
        },
        visualizerPrev: () => {
            if (UIRenderer.instance.visualizer?.presets?.['butterchurn']) {
                UIRenderer.instance.visualizer.presets['butterchurn'].prevPreset();
            }
        },
        visualizerCycle: () => {
            if (UIRenderer.instance.visualizer?.presets?.['butterchurn']) {
                UIRenderer.instance.visualizer.presets['butterchurn'].toggleCycle();
            }
        },
    };

    document.addEventListener('keydown', (e) => {
        if (e.defaultPrevented || e.isComposing || e.target.closest('input, textarea, select, [contenteditable]'))
            return;
        if ([' ', 'Enter'].includes(e.key) && e.target.closest('button, a[href], [role="button"], [role="menuitem"]'))
            return;
        if (hasOpenModal()) return;

        const shortcuts = keyboardShortcuts.getShortcuts();
        const pressedKey = (e.key || '').toLowerCase();
        const hasShift = e.shiftKey;
        const hasCtrl = e.ctrlKey || e.metaKey;
        const hasAlt = e.altKey;

        for (const [action, shortcut] of Object.entries(shortcuts)) {
            if (!shortcut?.key) continue;
            const shortcutKey = shortcut.key.toLowerCase();
            const matches =
                pressedKey === shortcutKey &&
                shortcut.shift === hasShift &&
                shortcut.ctrl === hasCtrl &&
                shortcut.alt === hasAlt;

            if (matches) {
                e.preventDefault();
                const actionFn = keyActionMap[action];
                if (actionFn) {
                    actionFn();
                }
                return;
            }
        }
    });
}

async function closeFullscreenOverlay() {
    if (UIRenderer.instance?.dismissFullscreenCover) {
        await UIRenderer.instance.dismissFullscreenCover();
        return;
    }

    if (window.location.hash === '#fullscreen') {
        window.history.back();
    } else {
        UIRenderer.instance?.closeFullscreenCover();
    }
}

async function disablePwaForAuthGate() {
    if (!('serviceWorker' in navigator)) return;

    try {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((registration) => registration.unregister()));
    } catch (error) {
        console.warn('Failed to unregister service workers:', error);
    }

    if ('caches' in window) {
        try {
            const cacheKeys = await caches.keys();
            await Promise.all(cacheKeys.map((key) => caches.delete(key)));
        } catch (error) {
            console.warn('Failed to clear caches:', error);
        }
    }
}

async function clearDevPwaRuntimeCaches() {
    if (!import.meta.env.DEV || !('caches' in window)) return;

    try {
        await Promise.all(['scripts', 'static-resources', 'images', 'media'].map((key) => caches.delete(key)));
    } catch (error) {
        console.warn('Failed to clear dev PWA runtime caches:', error);
    }
}

async function uploadCoverImage(file) {
    return uploadMediaImage(file);
}

document.addEventListener('DOMContentLoaded', async () => {
    document.querySelector('.skip-link')?.addEventListener('click', (event) => {
        event.preventDefault();
        document.getElementById('main-content')?.focus();
    });
    const syncInitialRoutePage = () => {
        const segment = window.location.pathname.split('/').filter(Boolean)[0] || 'home';
        const targetId = document.getElementById(`page-${segment}`) ? segment : 'home';
        document.querySelectorAll('.page').forEach((page) => {
            page.classList.toggle('active', page.id === `page-${targetId}`);
        });
        document.body.dataset.page = targetId;
    };

    syncInitialRoutePage();
    initModals();
    initCustomControls();

    await modernSettings.waitPending();

    // Request persistent storage to reduce risk of browser wiping data on updates or cleanup
    if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persist().catch(() => {
            // Ignore errors; persistence is a best-effort request
        });
    }

    if (import.meta.env.DEV) {
        window.monochrome = {
            LyricsManager,
            MusicAPI,
            Player,
            UIRenderer,
        };
    }

    // Haptic feedback on every click
    document.addEventListener('click', () => hapticLight(), { capture: true });

    // Initialize analytics
    initAnalytics();

    // Populate the version and commit shown on the About page
    {
        const repo = 'https://github.com/monochrome-music/monochrome';
        // eslint-disable-next-line no-undef
        const hash = typeof __COMMIT_HASH__ !== 'undefined' ? __COMMIT_HASH__ : 'dev';
        const isReleaseBuild = hash !== 'dev' && hash !== 'unknown';
        // eslint-disable-next-line no-undef
        document.getElementById('about-version').textContent = __APP_VERSION__;
        document.getElementById('about-commit-info').innerHTML = isReleaseBuild
            ? `Commit <a href="${repo}/commit/${hash}" target="_blank" rel="noopener noreferrer" class="text-link">${hash}</a>`
            : 'Development Build';
    }

    new ThemeStore();

    await MusicAPI.initialize(apiSettings);

    const audioPlayer = document.getElementById('audio-player');

    const storedQuality = localStorage.getItem('playback-quality') || 'LOSSLESS';
    const currentQuality = normalizeQualityToken(storedQuality) || storedQuality;
    if (currentQuality !== storedQuality) localStorage.setItem('playback-quality', currentQuality);
    await Player.initialize(audioPlayer, MusicAPI.instance, currentQuality);

    // Initialize tracker
    initTracker().catch(console.error);

    await UIRenderer.initialize(MusicAPI.instance, Player.instance);
    initPrefetch(MusicAPI.instance);

    /**
     * Scans the configured local media folder and refreshes `window.localFilesCache`.
     * Called by the folder-select button handler and by downloads.js after a
     * successful write to the local media folder.
     *
     * @param {boolean} [onlyIfAlreadyScanned=false] When true, skips the scan if
     *   `window.localFilesCache` has never been populated (i.e. the user hasn't
     *   visited the local tab yet).
     */
    async function scanLocalMediaFolder(onlyIfAlreadyScanned = false) {
        // Skip the scan if the user has never visited the local tab - they'll
        // get a fresh scan when they navigate there for the first time.
        if (onlyIfAlreadyScanned && !window.localFilesCache) return;

        // Prevent concurrent scans.
        if (window.localFilesScanInProgress) return;
        window.localFilesScanInProgress = true;

        try {
            const handle = await db.getSetting('local_folder_handle');
            if (!handle) return;

            const tracks = (window.localFilesCache = []);
            let idCounter = 0;
            const { readTrackMetadata } = await loadMetadataModule();

            // Request read permission before iterating. When the browser has
            // already granted it (e.g. within the same session or via a
            // persistent grant) this succeeds without a user gesture.
            if (typeof handle.requestPermission === 'function') {
                const permission = await handle.requestPermission({ mode: 'read' });
                if (permission !== 'granted') return;
            }

            async function scanBrowser(dirHandle) {
                for await (const entry of dirHandle.values()) {
                    if (entry.kind === 'file') {
                        const name = entry.name.toLowerCase();
                        if (
                            name.endsWith('.flac') ||
                            name.endsWith('.mp3') ||
                            name.endsWith('.m4a') ||
                            name.endsWith('.wav') ||
                            name.endsWith('.ogg')
                        ) {
                            const file = await entry.getFile();
                            const metadata = await readTrackMetadata(file);
                            metadata.id = `local-${idCounter++}-${file.name}`;
                            tracks.push(metadata);
                            UIRenderer.instance.renderLocalFiles();
                        }
                    } else if (entry.kind === 'directory') {
                        await scanBrowser(entry);
                    }
                }
            }
            await scanBrowser(handle);

            tracks.sort((a, b) => (a.artist.name || '').localeCompare(b.artist.name || ''));
            // Update only the local-files section without navigating to the library page.
            UIRenderer.instance.renderLocalFiles();
        } finally {
            window.localFilesScanInProgress = false;
        }

        return window.localFilesCache;
    }

    /**
     * Called by downloads.js (via window) after a successful write to the local
     * media folder so the track appears in Library > Local without the user
     * having to manually re-scan.
     *
     * When called with a `blob` and `filename` (single-track download case) it
     * performs a cheap partial update - reading metadata only from that one file
     * and inserting it into the existing cache - so the full folder does not need
     * to be re-walked.  When called with no arguments (bulk download case, or when
     * `localFilesCache` has never been populated) it falls back to a full rescan.
     */
    window.refreshLocalMediaFolder = async (blob = null, filename = null) => {
        if (blob && filename) {
            try {
                /** @type {import("./metadata.js")} */
                const { readTrackMetadata } = await loadMetadataModule();
                const baseName = filename.split('/').pop();
                const metadata = await readTrackMetadata(new Uint8Array(await blob.arrayBuffer()), {
                    filename: baseName,
                });
                const existing = window.localFilesCache || [];
                metadata.id = `local-${existing.length}-${baseName}`;
                window.localFilesCache = [...existing, metadata].sort((a, b) =>
                    (a.artist.name || '').localeCompare(b.artist.name || '')
                );
                UIRenderer.instance.renderLocalFiles();
            } catch {
                // Fall back to a full rescan if metadata extraction fails.
                await scanLocalMediaFolder(true);
            }
        } else {
            await scanLocalMediaFolder(!!window.localFilesCache);
        }
    };

    // Kick off a background scan of the saved local media folder on startup so
    // that the Library > Local tab is populated without requiring the user to
    // manually press "Load [folder]" every session.  The function internally
    // checks for a saved handle and (in browser mode) requests read permission,
    // so this is a silent no-op when no folder is configured or permission is not
    // yet granted.
    scanLocalMediaFolder().catch(console.error);

    const scrobbler = new MultiScrobbler();
    window.monochromeScrobbler = scrobbler;

    try {
        sidebarSectionSettings.apply();
    } catch {}
    const lyricsManager = await LyricsManager.initialize(MusicAPI.instance);
    UIRenderer.instance.lyricsManager = lyricsManager;

    updateLocalFilesSupportUI();

    // Kuroshiro is now loaded on-demand only when needed for Asian text with Romaji mode enabled

    const currentTheme = themeManager.getTheme();
    themeManager.setTheme(currentTheme);

    // Restore sidebar state
    document.body.classList.toggle('sidebar-collapsed', sidebarSettings.isCollapsed());
    syncSidebarToggle();

    // Render pinned items
    await UIRenderer.instance.renderPinnedItems();

    // Load settings module and initialize
    const { initializeSettings } = await loadSettingsModule();
    await initializeSettings(scrobbler, Player.instance, MusicAPI.instance, UIRenderer.instance);
    initCustomControls();
    document.documentElement.dataset.appReady = 'true';

    await initializePlayerEvents(Player.instance, audioPlayer, scrobbler, UIRenderer.instance);
    initializeTrackInteractions(
        Player.instance,
        MusicAPI.instance,
        document.querySelector('.main-content'),
        document.getElementById('context-menu'),
        lyricsManager,
        UIRenderer.instance,
        scrobbler
    );
    initializeUIInteractions(Player.instance, MusicAPI.instance, UIRenderer.instance);
    initializeKeyboardShortcuts(Player.instance, audioPlayer);

    // Restore UI state for the current track (like button, theme)
    if (Player.instance.currentTrack) {
        UIRenderer.instance.setCurrentTrack(Player.instance.currentTrack);
    }

    document.querySelector('.now-playing-bar')?.addEventListener('click', async (e) => {
        const isFullscreenBtn = Boolean(e.target.closest('#now-playing-fullscreen-btn'));
        const isMobileTrackTap =
            window.matchMedia('(max-width: 768px)').matches &&
            Boolean(e.target.closest('.track-info')) &&
            !e.target.closest('button, a[href]');
        if (!e.target.closest('.cover') && !isFullscreenBtn && !isMobileTrackTap) return;

        if (!Player.instance.currentTrack) {
            showNotification('Nothing Is Playing Yet.');
            return;
        }

        const mode = isFullscreenBtn || isMobileTrackTap ? 'cover' : nowPlayingSettings.getMode();

        if (mode === 'lyrics') {
            const isActive = sidePanelManager.isActive('lyrics');

            if (isActive) {
                sidePanelManager.close();
                clearLyricsPanelSync(Player.instance.activeElement, sidePanelManager.panel);
            } else {
                openLyricsPanel(Player.instance.currentTrack, Player.instance.activeElement, lyricsManager);
            }
        } else if (mode === 'cover') {
            const overlay = document.getElementById('fullscreen-cover-overlay');
            if (overlay && overlay.style.display === 'flex') {
                await closeFullscreenOverlay();
            } else {
                const nextTrack = Player.instance.getNextTrack();
                UIRenderer.instance.showFullscreenCover(
                    Player.instance.currentTrack,
                    nextTrack,
                    lyricsManager,
                    Player.instance.activeElement
                );
            }
        } else {
            // Default to 'album' mode - navigate to album
            const currentTrack = Player.instance.currentTrack;
            if (currentTrack.album?.id) {
                const albumId =
                    (await MusicAPI.instance.catalogEntityId?.(currentTrack, 'album', currentTrack.album.id)) ??
                    currentTrack.album.id;
                navigate(`/album/${albumId}`);
            }
        }
    });

    document.getElementById('close-fullscreen-cover-btn')?.addEventListener('click', async () => {
        await closeFullscreenOverlay();
    });

    document.getElementById('fullscreen-cover-overlay')?.addEventListener('click', (e) => {
        const coverImage = document.getElementById('fullscreen-cover-image');
        if (!coverImage) return;
        const isOnCoverImage = e.target.closest('#fullscreen-cover-image') || e.target.id === 'fullscreen-cover-image';
        if (!isOnCoverImage) return;

        const action = fullscreenCoverClickSettings.getAction();
        const overlay = document.getElementById('fullscreen-cover-overlay');
        const playerInstance = Player.instance;

        switch (action) {
            case 'exit':
                void closeFullscreenOverlay();
                break;
            case 'hide-ui':
                if (overlay) {
                    const isCurrentlyHidden = overlay.classList.contains('ui-hidden');
                    if (isCurrentlyHidden) {
                        overlay.classList.remove('ui-hidden');
                        const toggleBtn = document.getElementById('toggle-ui-btn');
                        if (toggleBtn) {
                            toggleBtn.classList.remove('active');
                            toggleBtn.classList.add('visible');
                            toggleBtn.dataset.tooltip = 'Hide Controls';
                            toggleBtn.setAttribute('aria-label', 'Hide Controls');
                        }
                    } else {
                        overlay.classList.add('ui-hidden');
                        const toggleBtn = document.getElementById('toggle-ui-btn');
                        if (toggleBtn) {
                            toggleBtn.classList.add('active');
                            toggleBtn.classList.remove('visible');
                            toggleBtn.dataset.tooltip = 'Show Controls';
                            toggleBtn.setAttribute('aria-label', 'Show Controls');
                        }
                    }
                    if (UIRenderer.instance && typeof UIRenderer.instance.setupUIToggleButton === 'function') {
                        if (UIRenderer.instance.uiToggleCleanup) {
                            UIRenderer.instance.uiToggleCleanup();
                        }
                        UIRenderer.instance.setupUIToggleButton(overlay);
                    }
                }
                break;
            case 'pause-resume':
                if (playerInstance) playerInstance.handlePlayPause();
                break;
            case 'next':
                if (playerInstance) playerInstance.playNext();
                break;
            case 'previous':
                if (playerInstance) playerInstance.playPrev();
                break;
            case 'nothing':
                break;
            default:
                void closeFullscreenOverlay();
        }
    });

    document.getElementById('sidebar-toggle')?.addEventListener('click', () => {
        const isCollapsed = document.body.classList.toggle('sidebar-collapsed');
        sidebarSettings.setCollapsed(isCollapsed);
        syncSidebarToggle();
    });

    document.querySelectorAll('.import-tab').forEach((tab) => {
        tab.addEventListener('click', () => selectImportType(tab.dataset.importType));
    });

    const csvSources = ['spotify', 'apple'];
    csvSources.forEach((source) => {
        document.getElementById(`csv-${source}-btn`)?.addEventListener('click', () => {
            csvSources.forEach((other) => {
                const isSelected = other === source;
                const chip = document.getElementById(`csv-${other}-btn`);
                chip.classList.toggle('active', isSelected);
                chip.setAttribute('aria-pressed', String(isSelected));
                document.getElementById(`csv-${other}-guide`).style.display = isSelected ? '' : 'none';
            });
            document.getElementById('csv-input-container').style.display = '';
        });
    });

    // Cover image upload functionality
    const coverUploadBtn = document.getElementById('playlist-cover-upload-btn');
    const coverFileInput = document.getElementById('playlist-cover-file-input');
    const coverToggleUrlBtn = document.getElementById('playlist-cover-toggle-url-btn');
    const coverUrlInput = document.getElementById('playlist-cover-input');
    const coverUploadStatus = document.getElementById('playlist-cover-upload-status');
    const coverUploadText = document.getElementById('playlist-cover-upload-text');

    const coverPreview = document.getElementById('playlist-cover-preview');
    const refreshCoverPreview = () => {
        if (!coverPreview || !coverUrlInput) return;
        const url = coverUrlInput.value.trim();
        if (url) {
            coverPreview.src = url;
        } else {
            coverPreview.removeAttribute('src');
        }
        coverUploadBtn?.classList.toggle('has-cover', !!url);
    };
    coverPreview?.addEventListener('error', () => {
        coverPreview.removeAttribute('src');
        coverUploadBtn?.classList.remove('has-cover');
    });
    coverUrlInput?.addEventListener('input', refreshCoverPreview);
    const playlistModalEl = document.getElementById('playlist-modal');
    if (playlistModalEl) {
        new MutationObserver(() => {
            if (playlistModalEl.classList.contains('active')) refreshCoverPreview();
        }).observe(playlistModalEl, { attributes: true, attributeFilter: ['class'] });
    }

    coverUploadBtn?.addEventListener('click', () => {
        coverFileInput?.click();
    });

    coverFileInput?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        // Validate file type
        if (!file.type.startsWith('image/')) {
            await showAlertDialog({ title: 'Not an Image', message: 'Choose a JPEG, PNG, WebP, GIF, or AVIF File.' });
            return;
        }

        // Show uploading status
        coverUploadStatus.style.display = '';
        coverUploadText.textContent = 'Uploading…';
        coverUploadBtn.disabled = true;

        try {
            coverUrlInput.value = await uploadCoverImage(file);
            refreshCoverPreview();
            coverUploadStatus.style.display = 'none';
        } catch (error) {
            coverUploadText.textContent = 'Upload Failed. Use an Image URL Instead.';
            console.error('Upload failed:', error);
        } finally {
            coverUploadBtn.disabled = false;
        }
    });

    coverToggleUrlBtn?.addEventListener('click', () => {
        const show = coverUrlInput.style.display === 'none';
        coverUrlInput.style.display = show ? '' : 'none';
        coverToggleUrlBtn.textContent = show ? 'Hide Image URL' : 'Use Image URL';
        if (show) coverUrlInput.focus();
    });

    document.getElementById('nav-back')?.addEventListener('click', () => {
        window.history.back();
    });

    document.getElementById('nav-forward')?.addEventListener('click', () => {
        window.history.forward();
    });

    document.getElementById('toggle-lyrics-btn')?.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!Player.instance.currentTrack) {
            showNotification('Nothing Is Playing Yet.');
            return;
        }

        const isActive = sidePanelManager.isActive('lyrics');

        if (isActive) {
            sidePanelManager.close();
            clearLyricsPanelSync(Player.instance.activeElement, sidePanelManager.panel);
        } else {
            openLyricsPanel(Player.instance.currentTrack, Player.instance.activeElement, lyricsManager);
        }
    });

    document.getElementById('download-current-btn')?.addEventListener('click', async () => {
        if (Player.instance.currentTrack) {
            await handleTrackAction(
                'download',
                Player.instance.currentTrack,
                Player.instance,
                MusicAPI.instance,
                lyricsManager,
                'track',
                UIRenderer.instance
            );
        }
    });

    // Auto-update lyrics when track changes
    let previousTrackId = null;
    const handleActiveAudioPlay = async (event) => {
        if (Player.instance.activeElement !== event.currentTarget) return;
        if (!Player.instance.currentTrack) return;

        // Update UI with current track info for theme
        UIRenderer.instance.setCurrentTrack(Player.instance.currentTrack);

        // Update Media Session with new track
        Player.instance.updateMediaSession(Player.instance.currentTrack);

        const currentTrackId = Player.instance.currentTrack.id;
        if (currentTrackId === previousTrackId) return;
        previousTrackId = currentTrackId;

        // Update lyrics panel if it's open
        if (sidePanelManager.isActive('lyrics')) {
            // Re-open forces update/refresh of content and sync
            openLyricsPanel(Player.instance.currentTrack, Player.instance.activeElement, lyricsManager, true);
        }

        // Update Fullscreen if it's open
        const fullscreenOverlay = document.getElementById('fullscreen-cover-overlay');
        if (fullscreenOverlay && getComputedStyle(fullscreenOverlay).display !== 'none') {
            const nextTrack = Player.instance.getNextTrack();
            UIRenderer.instance.showFullscreenCover(
                Player.instance.currentTrack,
                nextTrack,
                lyricsManager,
                Player.instance.activeElement
            );
        }

        // DEV: Auto-open fullscreen mode if ?fullscreen=1 in URL
        const urlParams = new URLSearchParams(window.location.search);
        if (
            urlParams.get('fullscreen') === '1' &&
            fullscreenOverlay &&
            getComputedStyle(fullscreenOverlay).display === 'none'
        ) {
            const nextTrack = Player.instance.getNextTrack();
            UIRenderer.instance.showFullscreenCover(
                Player.instance.currentTrack,
                nextTrack,
                lyricsManager,
                Player.instance.activeElement
            );
        }
    };
    Player.instance.audioElements.forEach((element) => element.addEventListener('play', handleActiveAudioPlay));

    initializeCollectionActions(lyricsManager);

    const createMenuBtn = document.getElementById('library-create-btn');
    const createMenu = document.getElementById('library-create-menu');
    const setCreateMenuOpen = (isOpen) => {
        createMenu.hidden = !isOpen;
        createMenuBtn.setAttribute('aria-expanded', String(isOpen));
        if (isOpen) createMenu.querySelector('button').focus();
    };
    document.addEventListener('click', (e) => {
        setCreateMenuOpen(createMenu.hidden && Boolean(e.target.closest('#library-create-btn')));
    });
    createMenu.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        setCreateMenuOpen(false);
        createMenuBtn.focus();
    });

    const refreshPlaylistViews = async (playlistId) => {
        const path = window.location.pathname;
        if (path === '/library') await UIRenderer.instance.renderLibraryPage();
        if (path === `/userplaylist/${playlistId}`) await UIRenderer.instance.renderPlaylistPage(playlistId, 'user');
    };

    const setPlaylistVisibility = async (playlist, isPublic) => {
        playlist.isPublic = isPublic;
        if (!isPublic) {
            // A playlist that was never published has nothing to withdraw.
            await syncManager.unpublishPlaylist(playlist.id).catch(() => {});
            return;
        }
        try {
            await syncManager.publishPlaylist(playlist);
        } catch (error) {
            console.error('Failed to publish playlist:', error);
            showNotification('Could Not Make the Playlist Public. Sign In, Then Try Again.', { type: 'error', error });
        }
    };

    const savePlaylist = async () => {
        const modal = document.getElementById('playlist-modal');
        const valueOf = (id) => document.getElementById(id).value.trim();
        let name = valueOf('playlist-name-input');
        let description = valueOf('playlist-description-input');
        let cover = valueOf('playlist-cover-input');
        const isPublic = document.getElementById('playlist-public-toggle').checked;
        const { editingId } = modal.dataset;

        if (editingId) {
            const playlist = await db.getPlaylist(editingId);
            if (!name || !playlist) {
                showNotification('Enter a Playlist Name.');
                return;
            }
            Object.assign(playlist, { name, cover, description });
            await setPlaylistVisibility(playlist, isPublic);
            await db.performTransaction('user_playlists', 'readwrite', (store) => store.put(playlist));
            await syncManager.syncUserPlaylist(playlist, 'update');
            modal.classList.remove('active');
            await refreshPlaylistViews(editingId);
            return;
        }

        const imported = await importSelectedPlaylistFile({
            strictAlbumMatch: document.getElementById('strict-album-match-toggle').checked,
        });
        if (!imported) return;
        if (imported.importedToLibrary) {
            modal.classList.remove('active');
            await refreshPlaylistViews();
            return;
        }
        name ||= imported.metadata?.title || '';
        description ||= imported.metadata?.annotation || '';
        cover ||= imported.metadata?.image || '';
        if (!name) {
            showNotification('Enter a Playlist Name.');
            return;
        }

        const tracks = [...imported.tracks, ...(modal._pendingTracks || [])];
        modal._pendingTracks = null;
        const playlist = await db.createPlaylist(name, tracks, cover, description);
        await setPlaylistVisibility(playlist, isPublic);
        await db.performTransaction('user_playlists', 'readwrite', (store) => store.put(playlist));
        await syncManager.syncUserPlaylist(playlist, 'create');
        modal.classList.remove('active');
        showNotification(`Created ${name}`);
        await refreshPlaylistViews();
        if (imported.missingTracks.length > 0) showMissingTracks(imported.missingTracks, name);
    };

    document.addEventListener('click', async (e) => {
        if (e.target.closest('#create-playlist-btn')) openPlaylistEditor({ allowImport: true });
        if (e.target.closest('#playlist-modal-save')) await savePlaylist();
        if (e.target.closest('#playlist-modal-cancel')) {
            document.getElementById('playlist-modal').classList.remove('active');
        }

        if (e.target.closest('#create-folder-btn')) {
            document.getElementById('folder-name-input').value = '';
            document.getElementById('folder-cover-input').value = '';
            document.getElementById('folder-modal').classList.add('active');
            document.getElementById('folder-name-input').focus();
        }

        if (e.target.closest('#folder-modal-save')) {
            const name = document.getElementById('folder-name-input').value.trim();
            const cover = document.getElementById('folder-cover-input').value.trim();
            if (!name) {
                showNotification('Enter a Folder Name.');
                return;
            }
            const folder = await db.createFolder(name, cover);
            await syncManager.syncUserFolder(folder, 'create');
            document.getElementById('folder-modal').classList.remove('active');
            await UIRenderer.instance.renderLibraryPage();
        }

        if (e.target.closest('#folder-modal-cancel')) {
            document.getElementById('folder-modal').classList.remove('active');
        }

        if (e.target.closest('#delete-folder-btn')) {
            const folderId = window.location.pathname.split('/')[2];
            const isConfirmed = await showConfirmDialog({
                title: 'Delete Folder',
                message: 'The Folder Is Deleted for Good. Its Playlists Stay in Your Library.',
                confirmLabel: 'Delete',
                isDanger: true,
            });
            if (!isConfirmed) return;
            await db.deleteFolder(folderId);
            await syncManager.syncUserFolder({ id: folderId }, 'delete');
            navigate('/library');
        }

        if (e.target.closest('#select-local-folder-btn') || e.target.closest('#change-local-folder-btn')) {
            try {
                const handle = await window.showDirectoryPicker({ id: 'music-folder', mode: 'read' });
                await db.saveSetting('local_folder_handle', handle);
                window.localFilesCache = undefined;
                const scan = scanLocalMediaFolder();
                await UIRenderer.instance.renderLibraryPage();
                await scan;
            } catch (error) {
                if (error.name === 'AbortError') return;
                console.error('Failed to open the local folder:', error);
                await showAlertDialog({
                    title: 'Folder Not Opened',
                    message: 'The Browser Could Not Read That Folder. Choose It Again and Allow Access.',
                });
            }
        }
    });

    const searchForm = document.getElementById('search-form');
    const searchInput = document.getElementById('search-input');

    UIRenderer.instance.setupSearchClearButton(searchInput);

    const performSearch = (query) => {
        if (query) {
            navigate(`/search/${encodeURIComponent(query)}`);
        }
    };

    const debouncedSearch = debounce((query) => {
        if (query && query === searchInput.value.trim()) {
            performSearch(query);
        }
    }, 3000);

    let suggestionsAbortController = null;
    const selectSearchSuggestion = (suggestion) => {
        const query = suggestion.searchTerm;
        searchInput.value = query;
        UIRenderer.instance.addToSearchHistory(query);
        const dropdown = document.getElementById('search-history');
        if (dropdown) dropdown.style.display = 'none';
        if (suggestion.kind === 'song' && suggestion.track?.tracksTrackId) {
            navigate(`/track/${suggestion.track.tracksTrackId}`);
            return;
        }
        performSearch(query);
    };
    const loadSearchSuggestions = debounce(async (query) => {
        if (query !== searchInput.value.trim() || document.activeElement !== searchInput) return;
        suggestionsAbortController?.abort();
        suggestionsAbortController = new AbortController();
        try {
            const suggestions = await MusicAPI.instance.searchSuggestions(query, {
                signal: suggestionsAbortController.signal,
                limit: 8,
            });
            if (query !== searchInput.value.trim() || document.activeElement !== searchInput) return;
            UIRenderer.instance.renderSearchSuggestions(suggestions, selectSearchSuggestion);
        } catch (error) {
            if (error.name !== 'AbortError') console.warn('Search suggestions failed:', error);
        }
    }, 350);

    const handleExternalLink = (query) => {
        const isExternalLink = query.includes('monochrome.tf/') || query.includes('monochrome.samidy.com/');

        if (isExternalLink) {
            const url = query.startsWith('http') ? query : 'https://' + query;
            try {
                const urlObj = new URL(url);
                let path = urlObj.pathname;
                path = path.replace(/\/+$/, '');
                const segments = path.split('/').filter((s) => s);
                if (segments.length >= 2) {
                    path = '/' + segments[0] + '/' + segments[1];
                }
                navigate(path);
                return true;
            } catch {
                return false;
            }
        }
        return false;
    };

    searchInput.addEventListener('input', (e) => {
        const query = e.target.value.trim();
        suggestionsAbortController?.abort();
        loadSearchSuggestions.cancel();
        if (!query) {
            UIRenderer.instance.renderSearchHistory();
            return;
        }

        if (handleExternalLink(query)) {
            return;
        }

        if (query.length >= 2) {
            loadSearchSuggestions(query);
        } else {
            const dropdown = document.getElementById('search-history');
            if (dropdown) dropdown.style.display = 'none';
        }
        debouncedSearch(query);
    });

    searchInput.addEventListener('keydown', (e) => {
        const dropdown = document.getElementById('search-history');
        const items = Array.from(dropdown.querySelectorAll('.search-suggestion-item'));
        const activeIndex = items.findIndex((item) => item.classList.contains('active'));

        if (e.key === 'Escape') {
            dropdown.style.display = 'none';
            return;
        }
        if (items.length === 0 || !['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) return;
        if (e.key === 'Enter' && activeIndex < 0) return;

        e.preventDefault();
        if (e.key === 'Enter') {
            items[activeIndex].click();
            return;
        }

        items.forEach((item) => item.classList.remove('active'));
        const nextIndex =
            e.key === 'ArrowDown' ? (activeIndex + 1) % items.length : (activeIndex - 1 + items.length) % items.length;
        items[nextIndex].classList.add('active');
        items[nextIndex].scrollIntoView({ block: 'nearest' });
    });

    searchInput.addEventListener('change', (e) => {
        const query = e.target.value.trim();
        if (query) {
            UIRenderer.instance.addToSearchHistory(query);
        }
    });

    searchInput.addEventListener('focus', () => {
        UIRenderer.instance.renderSearchHistory();
    });

    searchInput.addEventListener('click', () => {
        UIRenderer.instance.renderSearchHistory();
    });

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-bar')) {
            const historyEl = document.getElementById('search-history');
            if (historyEl) historyEl.style.display = 'none';
        }
    });

    searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const query = searchInput.value.trim();
        if (!query) return;

        if (!handleExternalLink(query)) {
            UIRenderer.instance.addToSearchHistory(query);
            performSearch(query);
            const historyEl = document.getElementById('search-history');
            if (historyEl) historyEl.style.display = 'none';
        }
    });

    window.addEventListener('online', () => showNotification('You Are Back Online'));
    window.addEventListener('offline', () =>
        showNotification('You Are Offline. Only Downloaded and Local Music Will Play.')
    );

    document.querySelector('.now-playing-bar .play-pause-btn').innerHTML = SVG_PLAY(20);

    const router = createRouter(UIRenderer.instance);

    let shownPath = window.location.pathname;

    const handleRouteChange = async (event) => {
        const overlay = document.getElementById('fullscreen-cover-overlay');
        const isFullscreenOpen = overlay && getComputedStyle(overlay).display === 'flex';

        if (isFullscreenOpen && window.location.hash !== '#fullscreen') {
            void UIRenderer.instance.dismissFullscreenCover();
        }

        if (event && event.state && event.state.exitTrap) {
            showNotification('Press Back Again to Exit');
            setTimeout(() => {
                if (history.state && history.state.exitTrap) {
                    history.pushState({ app: true }, '', window.location.pathname);
                }
            }, 2000);
            return;
        }

        // Back closes the open panel or dialog first if the setting is enabled. Links dispatch an untrusted event
        // through navigate() and still open their page.
        const isBackButton = event?.isTrusted && modalSettings.shouldInterceptBackToClose();
        if (isBackButton && (sidePanelManager.isOpen() || hasOpenModal())) {
            sidePanelManager.close();
            closeAllModals();
            history.pushState({ app: true }, '', shownPath);
            return;
        }

        // Close side panel (queue/lyrics) and modals on navigation if setting is enabled
        if (modalSettings.shouldCloseOnNavigation()) {
            sidePanelManager.close();
            closeAllModals();
        }

        const previousPath = shownPath;
        delete document.documentElement.dataset.routeReady;
        await router();
        shownPath = window.location.pathname;
        document.documentElement.dataset.routeReady = 'true';
        if (event && shownPath !== previousPath) {
            const heading = document.querySelector('#main-content .page.active h1');
            const destination = heading?.checkVisibility() ? heading : document.getElementById('main-content');
            if (destination) {
                destination.tabIndex = -1;
                destination.focus({ preventScroll: true });
            }
        }
        if (window.location.pathname.replace(/\/+$/, '') === '/about') {
            void fetchcontributors();
        }
        updateTabTitle(Player.instance);
    };

    window.addEventListener('popstate', handleRouteChange);

    document.body.addEventListener('click', (e) => {
        const link = e.target.closest('a');

        if (
            link &&
            !e.defaultPrevented &&
            !e.metaKey &&
            !e.ctrlKey &&
            !e.shiftKey &&
            !e.altKey &&
            link.origin === window.location.origin &&
            link.target !== '_blank' &&
            !link.hash &&
            !link.hasAttribute('download')
        ) {
            e.preventDefault();
            navigate(link.pathname);
        }
    });

    await handleRouteChange();

    audioPlayer.addEventListener('play', () => {
        updateTabTitle(Player.instance);
    });

    // PWA Update Logic
    let isNativeApp = false;
    try {
        isNativeApp = Capacitor.isNativePlatform();
    } catch {}

    if (isNativeApp) {
        console.log('PWA disabled for native app shell');
        await disablePwaForAuthGate().catch(console.error);
    } else if (window.__AUTH_GATE__) {
        console.log('PWA disabled for auth gate');
        await disablePwaForAuthGate().catch(console.error);
    } else {
        await clearDevPwaRuntimeCaches();

        {
            const updateSW = registerSW({
                onRegisteredSW(swScriptUrl, registration) {
                    console.log('Service Worker registered:', swScriptUrl, registration?.scope, {
                        controlled: !!navigator.serviceWorker.controller,
                    });
                },
                onRegisterError(error) {
                    console.warn('Service Worker registration failed:', error);
                },
                onNeedRefresh() {
                    if (import.meta.env.DEV) {
                        console.log('Service Worker update available in dev; reload manually when ready.');
                        return;
                    }

                    if (pwaUpdateSettings.isAutoUpdateEnabled()) {
                        // Auto-update: immediately activate the new service worker
                        updateSW(true);
                    } else {
                        // Show notification with Update button and dismiss option
                        showUpdateNotification(() => {
                            updateSW(true);
                        });
                    }
                },
                onOfflineReady() {
                    console.log('App ready to work offline');
                },
            });
        }
    }

    document.getElementById('customize-shortcuts-btn')?.addEventListener('click', () => {
        showCustomizeShortcuts();
    });

    // Listener for Pocketbase Sync updates
    window.addEventListener('library-changed', () => {
        const path = window.location.pathname;
        if (path === '/library') {
            UIRenderer.instance.renderLibraryPage();
        } else if (path === '/' || path === '/home') {
            UIRenderer.instance.renderHomePage();
        } else if (path.startsWith('/userplaylist/')) {
            const playlistId = path.split('/')[2];
            const content = document.querySelector('.main-content');
            const scroll = content ? content.scrollTop : 0;
            UIRenderer.instance.renderPlaylistPage(playlistId, 'user').then(() => {
                if (content) content.scrollTop = scroll;
            });
        }
    });
    window.addEventListener('history-changed', () => {
        const path = window.location.pathname;
        if (path === '/recent') {
            UIRenderer.instance.renderRecentPage();
        }
    });

    const accountImg = document.getElementById('header-account-img');
    const accountIcon = document.getElementById('header-account-icon');
    authManager.onAuthStateChanged(async (user) => {
        const data = user ? await syncManager.getUserData() : null;
        const avatarUrl = data?.profile?.avatar_url;
        if (avatarUrl) accountImg.src = `${avatarUrl}?s=100`;
        accountImg.hidden = !avatarUrl;
        accountIcon.hidden = Boolean(avatarUrl);
    });
});

function syncSidebarToggle() {
    const isCollapsed = document.body.classList.contains('sidebar-collapsed');
    const toggleBtn = document.getElementById('sidebar-toggle');
    const label = isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar';
    toggleBtn.innerHTML = isCollapsed ? SVG_RIGHT_ARROW(20) : SVG_LEFT_ARROW(20);
    toggleBtn.dataset.tooltip = label;
    toggleBtn.setAttribute('aria-label', label);
}

function showUpdateNotification(updateCallback) {
    // Remove any existing update notification
    const existingNotification = document.querySelector('.update-notification');
    if (existingNotification) {
        existingNotification.remove();
    }

    const notification = document.createElement('div');
    notification.className = 'update-notification';
    notification.innerHTML = `
        <p>A New Version Is Ready.</p>
        <button type="button" class="btn-primary" id="update-now-btn">Update Now</button>
        <button type="button" class="btn-icon" id="dismiss-update-btn" aria-label="Dismiss" data-tooltip="Dismiss">
            ${SVG_CLOSE(18)}
        </button>
    `;
    document.body.appendChild(notification);

    document.getElementById('update-now-btn').addEventListener('click', () => {
        if (typeof updateCallback === 'function') {
            updateCallback();
        } else if (updateCallback && updateCallback.postMessage) {
            updateCallback.postMessage({ action: 'skipWaiting' });
        } else {
            window.location.reload();
        }
    });

    document.getElementById('dismiss-update-btn').addEventListener('click', () => {
        notification.remove();
    });
}
