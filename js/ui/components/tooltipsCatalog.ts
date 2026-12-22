import { formatShortcutAria, getShortcutKeys, type ShortcutBinding } from '../../shortcutKeys.ts';

export interface TooltipMeta {
    title: string;
    shortcutKeys?: string[];
    ariaKeyshortcuts?: string;
}

interface CatalogEntry {
    title?: string;
    shortcutAction?: string;
    shortcut?: string[];
    ariaKeyshortcuts?: string;
    stateResolver?: (el: HTMLElement) => Partial<CatalogEntry>;
}

const normalize = (value: string | null | undefined): string => value?.replace(/\s+/g, ' ').trim() ?? '';

const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);
const CMD_KEY = isMac ? '⌘' : 'Ctrl';

const STATIC_BY_ID: Record<string, CatalogEntry> = {
    'sidebar-toggle': {
        stateResolver: (el) => ({
            title: normalize(el.getAttribute('aria-label')) || 'Collapse Sidebar',
        }),
    },
    'nav-back': {
        title: 'Go Back',
        shortcut: ['Alt', '←'],
        ariaKeyshortcuts: 'Alt+ArrowLeft',
    },
    'nav-forward': {
        title: 'Go Forward',
        shortcut: ['Alt', '→'],
        ariaKeyshortcuts: 'Alt+ArrowRight',
    },
    'search-input': {
        title: 'Search Music',
        shortcutAction: 'search',
    },
    'header-account-btn': {
        title: 'Account',
    },
    'command-palette-input': {
        title: 'Command Palette',
        shortcut: [CMD_KEY, 'K'],
        ariaKeyshortcuts: isMac ? 'Meta+k' : 'Control+k',
    },
    'now-playing-like-btn': {
        stateResolver: (el) => ({
            title: el.classList.contains('active') ? 'Remove From Library' : 'Save to Library',
        }),
    },
    'shuffle-btn': {
        shortcutAction: 'shuffle',
        stateResolver: (el) => ({
            title: el.classList.contains('active') ? 'Shuffle: On' : 'Shuffle',
        }),
    },
    'prev-btn': {
        title: 'Previous Track',
        shortcutAction: 'previousTrack',
    },
    'next-btn': {
        title: 'Next Track',
        shortcutAction: 'nextTrack',
    },
    'repeat-btn': {
        shortcutAction: 'repeat',
        stateResolver: (el) => ({
            title: normalize(el.getAttribute('aria-label')) || 'Repeat',
        }),
    },
    'progress-bar': {
        title: 'Playback Position',
        shortcutAction: 'seekForward',
    },
    'now-playing-party-btn': {
        title: 'Listening Party',
    },
    'now-playing-add-playlist-btn': {
        title: 'Add to Playlist',
    },
    'toggle-lyrics-btn': {
        title: 'Lyrics',
        shortcutAction: 'lyrics',
    },
    'download-current-btn': {
        title: 'Download Track',
    },
    'sleep-timer-btn': {
        title: 'Sleep Timer',
    },
    'studio-btn': {
        shortcutAction: 'studio',
        stateResolver: (el) => ({
            title: normalize(el.getAttribute('aria-label')) || 'Studio',
        }),
    },
    'queue-btn': {
        title: 'Queue',
        shortcutAction: 'queue',
    },
    'volume-btn': {
        shortcutAction: 'mute',
        stateResolver: (el) => ({
            title: normalize(el.getAttribute('aria-label')) || 'Mute',
        }),
    },
    'volume-bar': {
        title: 'Volume',
        shortcutAction: 'volumeUp',
    },
    'now-playing-fullscreen-btn': {
        title: 'Full Screen',
    },
    'toggle-ui-btn': {
        stateResolver: (el) => ({
            title: normalize(el.getAttribute('aria-label')) || 'Hide Controls',
        }),
    },
    'fs-studio-btn': {
        shortcutAction: 'studio',
        stateResolver: (el) => ({
            title: normalize(el.getAttribute('aria-label')) || 'Studio',
        }),
    },
    'fs-queue-btn': {
        title: 'Queue',
        shortcutAction: 'queue',
    },
    'fs-sleep-timer-btn': {
        title: 'Sleep Timer',
    },
    'toggle-fullscreen-lyrics-btn': {
        shortcutAction: 'lyrics',
        stateResolver: (el) => ({
            title: normalize(el.getAttribute('aria-label')) || 'Hide Lyrics',
        }),
    },
    'fs-visualizer-btn': {
        shortcutAction: 'visualizerCycle',
        stateResolver: (el) => ({
            title: normalize(el.getAttribute('aria-label')) || 'Turn Off Visualizer',
        }),
    },
    'close-fullscreen-cover-btn': {
        title: 'Close Full Screen',
        shortcutAction: 'escape',
    },
    'fs-progress-bar': {
        title: 'Playback Position',
        shortcutAction: 'seekForward',
    },
    'fs-like-btn': {
        stateResolver: (el) => ({
            title: el.classList.contains('active') ? 'Remove From Library' : 'Save to Library',
        }),
    },
    'fs-shuffle-btn': {
        shortcutAction: 'shuffle',
        stateResolver: (el) => ({
            title: el.classList.contains('active') ? 'Shuffle: On' : 'Shuffle',
        }),
    },
    'fs-prev-btn': {
        title: 'Previous Track',
        shortcutAction: 'previousTrack',
    },
    'fs-play-pause-btn': {
        shortcutAction: 'playPause',
    },
    'fs-next-btn': {
        title: 'Next Track',
        shortcutAction: 'nextTrack',
    },
    'fs-repeat-btn': {
        shortcutAction: 'repeat',
        stateResolver: (el) => ({
            title: normalize(el.getAttribute('aria-label')) || 'Repeat',
        }),
    },
    'fs-volume-btn': {
        shortcutAction: 'mute',
        stateResolver: (el) => ({
            title: normalize(el.getAttribute('aria-label')) || 'Mute',
        }),
    },
    'fs-volume-bar': {
        title: 'Volume',
        shortcutAction: 'volumeUp',
    },
    'refresh-home-btn': {
        title: 'Refresh Recommendations',
    },
    'library-view-btn': {
        stateResolver: (el) => ({
            title: normalize(el.getAttribute('aria-label')) || 'Show as List',
        }),
    },
    'download-liked-tracks-btn': {
        title: 'Download Liked Songs',
    },
    'like-album-btn': {
        title: 'Save Album',
    },
    'add-album-to-playlist-btn': {
        title: 'Add Album to Playlist',
    },
    'download-album-btn': {
        title: 'Download Album',
    },
    'album-menu-btn': {
        title: 'More Options',
    },
    'like-playlist-btn': {
        title: 'Save Playlist',
    },
    'download-playlist-btn': {
        title: 'Download Playlist',
    },
    'playlist-menu-btn': {
        title: 'More Options',
    },
    'refresh-recommended-songs-btn': {
        title: 'Refresh Recommendations',
    },
    'like-mix-btn': {
        title: 'Save Mix',
    },
    'download-mix-btn': {
        title: 'Download Mix',
    },
    'like-artist-btn': {
        title: 'Follow Artist',
    },
    'download-discography-btn': {
        title: 'Download Discography',
    },
    'artist-menu-btn': {
        title: 'More Options',
    },
    'party-chat-send-btn': {
        title: 'Send Message',
    },
    'close-side-panel-btn': {
        title: 'Close Panel',
        shortcutAction: 'escape',
    },
    'save-queue-btn': {
        title: 'Save Queue as Playlist',
    },
    'add-to-playlist-queue-btn': {
        title: 'Add Queue to Playlist',
    },
    'clear-queue-btn': {
        title: 'Clear Queue',
    },
    'playlist-modal-cancel': {
        title: 'Cancel',
        shortcutAction: 'escape',
    },
    'folder-modal-cancel': {
        title: 'Cancel',
        shortcutAction: 'escape',
    },
    'edit-profile-cancel': {
        title: 'Cancel',
        shortcutAction: 'escape',
    },
    'custom-db-cancel': {
        title: 'Cancel',
        shortcutAction: 'escape',
    },
};

function resolveStaticClassEntry(
    el: HTMLElement,
    getShortcut: (action: string) => ShortcutBinding | null
): TooltipMeta | null {
    if (el.matches('.play-pause-btn')) {
        const label = normalize(el.getAttribute('aria-label')) || normalize(el.dataset.tooltip) || 'Play';
        const shortcut = getShortcut('playPause');
        return {
            title: label,
            shortcutKeys: getShortcutKeys(shortcut),
            ariaKeyshortcuts: formatShortcutAria(shortcut),
        };
    }

    if (el.matches('.card-play-btn')) {
        const cardTitle = normalize(el.closest('.card')?.querySelector('.card-title a')?.textContent);
        return {
            title: cardTitle ? `Play ${cardTitle}` : 'Play',
        };
    }
    if (el.matches('.card-menu-btn, .track-menu-btn')) {
        return { title: 'More Options' };
    }
    if (el.matches('.like-btn, .queue-like-btn')) {
        return { title: el.classList.contains('active') ? 'Remove From Library' : 'Save to Library' };
    }
    if (el.matches('.queue-move-up-btn')) {
        return { title: 'Move Up' };
    }
    if (el.matches('.queue-move-down-btn')) {
        return { title: 'Move Down' };
    }
    if (el.matches('.queue-remove-btn')) {
        return { title: 'Remove From Queue' };
    }
    if (el.matches('.search-clear-btn')) {
        return { title: normalize(el.getAttribute('aria-label')) || 'Clear' };
    }
    if (el.matches('.modal-x, .close-modal-btn')) {
        const esc = getShortcut('escape');
        return {
            title: 'Close',
            shortcutKeys: getShortcutKeys(esc),
            ariaKeyshortcuts: formatShortcutAria(esc),
        };
    }

    if (el.matches('.sidebar-nav .nav-item a')) {
        const label = normalize(el.querySelector('span')?.textContent) || normalize(el.getAttribute('aria-label'));
        if (label) return { title: label };
    }

    if (el.matches('.mono-color-swatch')) {
        const label = normalize(el.getAttribute('aria-label')) || normalize(el.dataset.tooltip) || 'Pick Color';
        return { title: label };
    }

    return null;
}

export function resolveTooltipMeta(
    target: HTMLElement,
    getShortcut: (action: string) => ShortcutBinding | null
): TooltipMeta | null {
    const idEntry = target.id ? STATIC_BY_ID[target.id] : undefined;
    const stateOverride = idEntry?.stateResolver ? idEntry.stateResolver(target) : undefined;
    const mergedIdEntry = idEntry ? { ...idEntry, ...stateOverride } : undefined;

    const explicitTitle = normalize(target.dataset.tooltip);
    const explicitShortcutAction = normalize(target.dataset.shortcutAction);
    const explicitShortcutRaw = normalize(target.dataset.tooltipShortcut);

    const dynamicClassEntry = resolveStaticClassEntry(target, getShortcut);

    const title =
        normalize(stateOverride?.title) ||
        explicitTitle ||
        mergedIdEntry?.title ||
        dynamicClassEntry?.title ||
        normalize(target.getAttribute('aria-label')) ||
        normalize(target.textContent);

    if (!title) return null;

    const actionKey = explicitShortcutAction || mergedIdEntry?.shortcutAction;
    const boundShortcut = actionKey ? getShortcut(actionKey) : null;

    const shortcutKeys = boundShortcut
        ? getShortcutKeys(boundShortcut)
        : explicitShortcutRaw
          ? explicitShortcutRaw
                .split('+')
                .map((k) => k.trim())
                .filter(Boolean)
          : mergedIdEntry?.shortcut || dynamicClassEntry?.shortcutKeys;

    const ariaKeyshortcuts =
        formatShortcutAria(boundShortcut) || mergedIdEntry?.ariaKeyshortcuts || dynamicClassEntry?.ariaKeyshortcuts;

    return {
        title,
        ...(shortcutKeys?.length ? { shortcutKeys } : {}),
        ...(ariaKeyshortcuts ? { ariaKeyshortcuts } : {}),
    };
}

/**
 * Ensures unlabeled controls and shortcut-bound controls receive accessible attributes.
 */
export function applyAccessibleDefaults(
    root: ParentNode,
    getShortcut: (action: string) => ShortcutBinding | null
): void {
    const candidates = root.querySelectorAll<HTMLElement>(
        'button, a[href], [role="button"], [role="slider"], input[type="range"], input[type="checkbox"], [data-shortcut-action], #search-input, #command-palette-input'
    );
    for (const el of candidates) {
        const idEntry = el.id ? STATIC_BY_ID[el.id] : undefined;
        const action = normalize(el.dataset.shortcutAction) || idEntry?.shortcutAction;
        if (action) {
            const ariaKeys = formatShortcutAria(getShortcut(action));
            if (ariaKeys) el.setAttribute('aria-keyshortcuts', ariaKeys);
        } else if (idEntry?.ariaKeyshortcuts && !el.hasAttribute('aria-keyshortcuts')) {
            el.setAttribute('aria-keyshortcuts', idEntry.ariaKeyshortcuts);
        }

        if (el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby')) continue;
        if (normalize(el.textContent)) continue;

        const meta = resolveTooltipMeta(el, getShortcut);
        if (meta?.title) {
            el.setAttribute('aria-label', meta.title);
        }
    }
}
