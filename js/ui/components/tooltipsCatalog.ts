import { formatShortcutAria, getShortcutKeys, type ShortcutBinding } from '../../shortcutKeys.ts';

export interface TooltipMeta {
    title: string;
    description?: string;
    shortcutKeys?: string[];
    ariaKeyshortcuts?: string;
}

interface CatalogEntry {
    title?: string;
    description: string;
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
        description: 'Collapse or Expand the Navigation Sidebar',
        stateResolver: (el) => {
            const label = normalize(el.getAttribute('aria-label')) || 'Collapse Sidebar';
            const expanded = label.toLowerCase().includes('collapse');
            return {
                title: label,
                description: expanded
                    ? 'Collapse the Sidebar to Maximize Main Content Width'
                    : 'Expand the Sidebar to Show Navigation Links',
            };
        },
    },
    'nav-back': {
        title: 'Go Back',
        description: 'Navigate to the Previous Page in History',
        shortcut: ['Alt', '←'],
        ariaKeyshortcuts: 'Alt+ArrowLeft',
    },
    'nav-forward': {
        title: 'Go Forward',
        description: 'Navigate to the Next Page in History',
        shortcut: ['Alt', '→'],
        ariaKeyshortcuts: 'Alt+ArrowRight',
    },
    'search-input': {
        title: 'Search Music',
        description: 'Search Tracks, Albums, Artists, Playlists, and Podcasts',
        shortcutAction: 'search',
    },
    'header-account-btn': {
        title: 'Account',
        description: 'Manage Profile, Sync Status, and Sign-In Settings',
    },
    'command-palette-input': {
        title: 'Command Palette',
        description: 'Search Commands, Playback Controls, Music, and Settings',
        shortcut: [CMD_KEY, 'K'],
        ariaKeyshortcuts: isMac ? 'Meta+k' : 'Control+k',
    },
    'now-playing-like-btn': {
        description: 'Save or Remove the Current Track From Your Liked Library',
        stateResolver: (el) => ({
            title: el.classList.contains('active') ? 'Remove From Library' : 'Save to Library',
            description: el.classList.contains('active')
                ? 'Remove the Current Track From Your Liked Songs'
                : 'Save the Current Track to Your Liked Songs',
        }),
    },
    'shuffle-btn': {
        shortcutAction: 'shuffle',
        description: 'Randomize Upcoming Queue Order',
        stateResolver: (el) => ({
            title: el.classList.contains('active') ? 'Shuffle: On' : 'Shuffle',
            description: el.classList.contains('active')
                ? 'Restore Original Sequential Queue Order'
                : 'Shuffle Upcoming Tracks in the Queue',
        }),
    },
    'prev-btn': {
        title: 'Previous Track',
        description: 'Restart Current Track or Jump to the Previous Track',
        shortcutAction: 'previousTrack',
    },
    'next-btn': {
        title: 'Next Track',
        description: 'Skip to the Next Track in the Queue',
        shortcutAction: 'nextTrack',
    },
    'repeat-btn': {
        shortcutAction: 'repeat',
        description: 'Cycle Repeat Mode Between Off, Queue, and Current Track',
        stateResolver: (el) => {
            const label = normalize(el.getAttribute('aria-label')) || 'Repeat';
            if (label.toLowerCase().includes('track')) {
                return { title: label, description: 'Repeating Current Track; Activate to Turn Repeat Off' };
            }
            if (label.toLowerCase().includes('queue')) {
                return { title: label, description: 'Repeating Entire Queue; Activate to Repeat Single Track' };
            }
            return { title: label, description: 'Repeat Off; Activate to Repeat the Queue' };
        },
    },
    'progress-bar': {
        title: 'Playback Position',
        description: 'Click, Drag, or Use Arrow Keys to Seek Playback Position',
        shortcutAction: 'seekForward',
    },
    'now-playing-party-btn': {
        title: 'Listening Party',
        description: 'Open or Manage Your Active Listening Party Room',
    },
    'now-playing-add-playlist-btn': {
        title: 'Add to Playlist',
        description: 'Add the Current Track to One of Your Playlists',
    },
    'toggle-lyrics-btn': {
        title: 'Lyrics',
        description: 'Open or Close the Synchronized Lyrics Side Panel',
        shortcutAction: 'lyrics',
    },
    'download-current-btn': {
        title: 'Download Track',
        description: 'Save the Current Track Audio File Offline',
    },
    'sleep-timer-btn': {
        title: 'Sleep Timer',
        description: 'Automatically Pause Playback After a Timed Countdown',
    },
    'queue-btn': {
        title: 'Queue',
        description: 'Open or Close the Playback Queue Side Panel',
        shortcutAction: 'queue',
    },
    'volume-btn': {
        shortcutAction: 'mute',
        description: 'Mute or Unmute Audio Playback',
        stateResolver: (el) => {
            const label = normalize(el.getAttribute('aria-label')) || 'Mute';
            return {
                title: label,
                description: label.toLowerCase().includes('unmute')
                    ? 'Restore Previous Audio Output Volume'
                    : 'Silence Audio Output Without Stopping Playback',
            };
        },
    },
    'volume-bar': {
        title: 'Volume',
        description: 'Adjust Playback Output Volume Level',
        shortcutAction: 'volumeUp',
    },
    'now-playing-fullscreen-btn': {
        title: 'Full Screen Player',
        description: 'Open Full Screen Cover Art, Visualizer, and Lyrics Mode',
        shortcutAction: 'escape',
    },
    'side-panel-resizer': {
        title: 'Resize Side Panel',
        description: 'Drag Horizontally or Use Left and Right Arrow Keys to Resize Panel Width',
        shortcut: ['←', '→'],
    },
    'fullscreen-dismiss-handle': {
        title: 'Close Full Screen',
        description: 'Return From Full Screen Mode to the Standard View',
        shortcutAction: 'escape',
    },
    'toggle-ui-btn': {
        description: 'Toggle Full Screen Overlay Controls Visibility',
        stateResolver: (el) => {
            const label = normalize(el.getAttribute('aria-label')) || 'Hide Controls';
            return {
                title: label,
                description: label.toLowerCase().includes('show')
                    ? 'Reveal Playback Controls Over Artwork or Visualizer'
                    : 'Hide Controls for an Unobstructed Artwork or Visualizer View',
            };
        },
    },
    'fs-queue-btn': {
        title: 'Queue',
        description: 'View and Manage Upcoming Tracks in the Queue',
        shortcutAction: 'queue',
    },
    'fs-sleep-timer-btn': {
        title: 'Sleep Timer',
        description: 'Automatically Pause Playback After a Timed Countdown',
    },
    'toggle-fullscreen-lyrics-btn': {
        description: 'Show or Hide Synchronized Lyrics in Full Screen Mode',
        shortcutAction: 'lyrics',
        stateResolver: (el) => {
            const label = normalize(el.getAttribute('aria-label')) || 'Hide Lyrics';
            return {
                title: label,
                description: label.toLowerCase().includes('show')
                    ? 'Display Synchronized Lyrics Alongside Artwork'
                    : 'Hide Lyrics Overlay in Full Screen View',
            };
        },
    },
    'fs-visualizer-btn': {
        description: 'Toggle the Audio Visualizer Canvas Behind Full Screen Art',
        shortcutAction: 'visualizerCycle',
        stateResolver: (el) => {
            const label = normalize(el.getAttribute('aria-label')) || 'Turn Off Visualizer';
            return {
                title: label,
                description: label.toLowerCase().includes('off')
                    ? 'Disable Audio Visualizer and Show Album Artwork'
                    : 'Enable Real-Time Audio Visualizer Rendering',
            };
        },
    },
    'close-fullscreen-cover-btn': {
        title: 'Close Full Screen',
        description: 'Exit Full Screen Player View',
        shortcutAction: 'escape',
    },
    'fs-progress-bar': {
        title: 'Playback Position',
        description: 'Click, Drag, or Use Arrow Keys to Seek Track Position',
        shortcutAction: 'seekForward',
    },
    'fs-like-btn': {
        description: 'Save or Remove Current Track From Liked Library',
        stateResolver: (el) => ({
            title: el.classList.contains('active') ? 'Remove From Library' : 'Save to Library',
            description: el.classList.contains('active')
                ? 'Remove This Track From Liked Songs'
                : 'Add This Track to Liked Songs',
        }),
    },
    'fs-shuffle-btn': {
        shortcutAction: 'shuffle',
        description: 'Toggle Queue Shuffle Mode',
        stateResolver: (el) => ({
            title: el.classList.contains('active') ? 'Shuffle: On' : 'Shuffle',
            description: el.classList.contains('active')
                ? 'Turn Off Random Playback Order'
                : 'Play Upcoming Tracks in Random Order',
        }),
    },
    'fs-prev-btn': {
        title: 'Previous Track',
        description: 'Restart Track or Play Previous Queue Item',
        shortcutAction: 'previousTrack',
    },
    'fs-play-pause-btn': {
        description: 'Start or Pause Playback of Current Track',
        shortcutAction: 'playPause',
    },
    'fs-next-btn': {
        title: 'Next Track',
        description: 'Advance to the Next Track in Queue',
        shortcutAction: 'nextTrack',
    },
    'fs-repeat-btn': {
        shortcutAction: 'repeat',
        description: 'Cycle Repeat Mode Between Off, Queue, and Track',
        stateResolver: (el) => {
            const label = normalize(el.getAttribute('aria-label')) || 'Repeat';
            return {
                title: label,
                description: `Current Mode: ${label}. Activate to Cycle Repeat Setting`,
            };
        },
    },
    'fs-volume-btn': {
        shortcutAction: 'mute',
        description: 'Mute or Unmute Audio Output',
        stateResolver: (el) => {
            const label = normalize(el.getAttribute('aria-label')) || 'Mute';
            return {
                title: label,
                description: label.toLowerCase().includes('unmute')
                    ? 'Restore Previous Output Volume'
                    : 'Silence Output Volume Immediately',
            };
        },
    },
    'fs-volume-bar': {
        title: 'Volume',
        description: 'Adjust Audio Output Level',
        shortcutAction: 'volumeUp',
    },
    'home-start-infinite-radio-btn': {
        title: 'Start Infinite Radio',
        description: 'Generate a Continuous Mix Based on Your Recent Listening',
    },
    'refresh-home-btn': {
        title: 'Refresh Recommendations',
        description: 'Reload Personalized Home Shelves and Song Picks',
    },
    'library-create-btn': {
        title: 'Create Item',
        description: 'Open Menu to Create a New Playlist or Folder',
    },
    'create-playlist-btn': {
        title: 'New Playlist',
        description: 'Create or Import a Custom Playlist in Your Library',
    },
    'create-folder-btn': {
        title: 'New Folder',
        description: 'Create a Folder to Organize Library Playlists',
    },
    'library-sort-btn': {
        title: 'Sort Library',
        description: 'Cycle Sort Order Between Recent, Alphabetical, and Track Count',
    },
    'library-view-btn': {
        description: 'Toggle Between Grid Cards and Compact List View',
        stateResolver: (el) => {
            const label = normalize(el.getAttribute('aria-label')) || 'Show as List';
            return {
                title: label,
                description: label.toLowerCase().includes('grid')
                    ? 'Display Library Items as Visual Cards'
                    : 'Display Library Items in a Compact Rows List',
            };
        },
    },
    'shuffle-liked-tracks-btn': {
        title: 'Shuffle Liked Songs',
        description: 'Play All Liked Songs in Random Order',
    },
    'download-liked-tracks-btn': {
        title: 'Download Liked Songs',
        description: 'Export All Liked Songs as an Archive Download',
    },
    'library-liked-tracks-search': {
        title: 'Filter Liked Songs',
        description: 'Type to Filter Saved Tracks by Title, Artist, or Album',
    },
    'select-local-folder-btn': {
        title: 'Select Music Folder',
        description: 'Grant Browser Read Access to a Local Audio Directory',
    },
    'change-local-folder-btn': {
        title: 'Change Music Folder',
        description: 'Pick a Different Local Audio Folder to Scan',
    },
    'play-album-btn': {
        title: 'Play Album',
        description: 'Start Playing Tracks From the Beginning of This Album',
    },
    'shuffle-album-btn': {
        title: 'Shuffle Album',
        description: 'Queue All Tracks on This Album in Random Order',
    },
    'like-album-btn': {
        title: 'Save Album',
        description: 'Add or Remove This Album From Your Library',
    },
    'add-album-to-playlist-btn': {
        title: 'Add Album to Playlist',
        description: 'Append Every Track in This Album to a Playlist',
    },
    'download-album-btn': {
        title: 'Download Album',
        description: 'Download All Tracks in This Album for Offline Playback',
    },
    'album-menu-btn': {
        title: 'Album Options',
        description: 'Open Context Actions for Queueing, Blocking, or Sharing',
    },
    'play-playlist-btn': {
        title: 'Play Playlist',
        description: 'Start Playing From the Top of This Playlist',
    },
    'shuffle-playlist-btn': {
        title: 'Shuffle Playlist',
        description: 'Shuffle and Play All Tracks in This Playlist',
    },
    'like-playlist-btn': {
        title: 'Save Playlist',
        description: 'Pin or Remove This Playlist From Your Library',
    },
    'download-playlist-btn': {
        title: 'Download Playlist',
        description: 'Download All Playlist Tracks to Disk',
    },
    'playlist-menu-btn': {
        title: 'Playlist Options',
        description: 'Open Edit, Export, Queue, or Delete Actions for This Playlist',
    },
    'track-list-search-input': {
        title: 'Filter Tracks',
        description: 'Filter Displayed Tracks by Title, Artist, or Album',
    },
    'sort-playlist-btn': {
        title: 'Sort Tracks',
        description: 'Choose Custom, Date Added, Title, Artist, or Album Sort Order',
    },
    'refresh-recommended-songs-btn': {
        title: 'Refresh Recommendations',
        description: 'Fetch New Song Suggestions Matching This Playlist',
    },
    'delete-folder-btn': {
        title: 'Delete Folder',
        description: 'Remove This Folder Without Deleting Playlists Inside',
    },
    'play-mix-btn': {
        title: 'Play Mix',
        description: 'Start Playing This Generated Mix',
    },
    'like-mix-btn': {
        title: 'Save Mix',
        description: 'Save or Remove This Mix From Your Library',
    },
    'download-mix-btn': {
        title: 'Download Mix',
        description: 'Download All Tracks From This Mix',
    },
    'shuffle-artist-btn': {
        title: 'Play Top Tracks',
        description: 'Shuffle and Play Top Tracks by This Artist',
    },
    'artist-mix-btn': {
        title: 'Artist Radio',
        description: 'Launch an Artist Radio Mix Seeded by This Artist',
    },
    'like-artist-btn': {
        title: 'Follow Artist',
        description: 'Save or Remove This Artist From Your Library',
    },
    'download-discography-btn': {
        title: 'Download Discography',
        description: 'Choose Albums, EPs, or Singles to Download in Bulk',
    },
    'artist-menu-btn': {
        title: 'Artist Options',
        description: 'Open Copy Link, Block Artist, or Radio Actions',
    },
    'play-podcasts-btn': {
        title: 'Play Podcast',
        description: 'Start Playing This Podcast Episode or Feed',
    },
    'play-tracker-artist-btn': {
        title: 'Play Unreleased Tracks',
        description: 'Play Unreleased Tracks Listed Under This Artist Sheet',
    },
    'play-tracker-project-btn': {
        title: 'Play Project',
        description: 'Play Tracks From This Unreleased Project',
    },
    'shuffle-tracker-project-btn': {
        title: 'Shuffle Project',
        description: 'Shuffle Tracks From This Unreleased Project',
    },
    'load-unreleased-btn': {
        title: 'Open Tracker Sheet',
        description: 'Load Tracks From the Entered Google Sheet ID or URL',
    },
    'play-track-btn': {
        title: 'Play Track',
        description: 'Play This Track Immediately',
    },
    'track-lyrics-btn': {
        title: 'Show Lyrics',
        description: 'Open Synchronized or Static Lyrics for This Track',
    },
    'profile-edit-btn': {
        title: 'Edit Profile',
        description: 'Customize Your Public Username, Avatar, Bio, and Favorites',
    },
    'parties-return-btn': {
        title: 'Return to Party',
        description: 'Rejoin Your Active Listening Party Room',
    },
    'create-party-btn': {
        title: 'Create Listening Party',
        description: 'Host a New Shared Listening Room and Copy Invite Link',
    },
    'copy-party-link-btn': {
        title: 'Copy Invite Link',
        description: 'Copy the Listening Party URL to Your Clipboard',
    },
    'leave-party-btn': {
        title: 'Leave Party',
        description: 'Disconnect From the Current Listening Party',
    },
    'party-chat-input': {
        title: 'Party Chat Message',
        description: 'Type a Message and Press Enter to Send in Party Chat',
    },
    'party-chat-send-btn': {
        title: 'Send Message',
        description: 'Post Your Message to Party Chat',
    },
    'settings-search-input': {
        title: 'Search Settings',
        description: 'Filter Settings Options Across All Tabs by Keyword',
    },
    'open-theme-store-btn': {
        title: 'Browse Theme Store',
        description: 'Explore Community Themes or Upload Your Own Custom CSS Theme',
    },
    'ct-unapply-btn': {
        title: 'Remove Custom Theme',
        description: 'Deactivate the Currently Applied Community Theme',
    },
    'font-google-apply': {
        title: 'Apply Google Font',
        description: 'Load and Apply the Specified Google Font Family',
    },
    'font-url-apply': {
        title: 'Apply Font URL',
        description: 'Load and Apply a Custom Stylesheet Font URL',
    },
    'font-upload-btn': {
        title: 'Upload Font File',
        description: 'Import a Local WOFF2, WOFF, TTF, or OTF Font File',
    },
    'eq-reset-btn': {
        title: 'Reset Parametric EQ',
        description: 'Flatten All Parametric Equalizer Bands to 0 dB',
    },
    'legacy-graphic-eq-reset-btn': {
        title: 'Reset Graphic EQ',
        description: 'Flatten All Graphic Equalizer Sliders to 0 dB',
    },
    'autoeq-run-btn': {
        title: 'Compute AutoEQ Curve',
        description: 'Fit Equalizer Filters Toward the Selected Target Response',
    },
    'autoeq-download-btn': {
        title: 'Download AutoEQ Profile',
        description: 'Export the Calculated AutoEQ Curve as Text',
    },
    'autoeq-save-btn': {
        title: 'Save Custom Profile',
        description: 'Store the Current Equalizer Curve as a Saved Custom Preset',
    },
    'speaker-autoeq-btn': {
        title: 'Run Speaker AutoEQ',
        description: 'Apply Target Room Correction to Selected Speaker Measurements',
    },
    'manage-blocked-btn': {
        title: 'Manage Blocked Content',
        description: 'View and Unblock Hidden Artists, Albums, and Tracks',
    },
    'clear-all-blocked-btn': {
        title: 'Clear All Blocked Content',
        description: 'Remove All Content Blocks Immediately',
    },
    'clear-cache-btn': {
        title: 'Clear Cache',
        description: 'Purge Cached API Responses Without Deleting Library Data',
    },
    'reset-shortcuts-btn': {
        title: 'Reset All Shortcuts',
        description: 'Restore Every Keyboard Shortcut to Its Default Binding',
    },
    'donate-submit': {
        title: 'Continue to Payment',
        description: 'Generate a One-Time Crypto Deposit Address for Your Support',
    },
    'playlist-modal-cancel': {
        title: 'Cancel',
        description: 'Discard Changes and Close Playlist Dialog',
        shortcutAction: 'escape',
    },
    'playlist-modal-save': {
        title: 'Save Playlist',
        description: 'Save Playlist Details and Cover Image Changes',
    },
    'playlist-share-btn': {
        title: 'Share Playlist',
        description: 'Copy Shareable Playlist Link to Clipboard',
    },
    'folder-modal-cancel': {
        title: 'Cancel',
        description: 'Close Folder Dialog Without Saving',
        shortcutAction: 'escape',
    },
    'folder-modal-save': {
        title: 'Create Folder',
        description: 'Save Folder Details to Your Library',
    },
    'edit-profile-cancel': {
        title: 'Cancel',
        description: 'Close Profile Editor Without Saving',
        shortcutAction: 'escape',
    },
    'edit-profile-save': {
        title: 'Save Profile',
        description: 'Publish Profile Updates and Privacy Preferences',
    },
    'custom-db-reset': {
        title: 'Reset Endpoints',
        description: 'Restore Default PocketBase Backend URLs',
    },
    'custom-db-cancel': {
        title: 'Cancel',
        description: 'Close Custom Backend Dialog Without Saving',
        shortcutAction: 'escape',
    },
    'custom-db-save': {
        title: 'Save and Reload',
        description: 'Save Custom Backend URLs and Reload the App',
    },
    'close-side-panel-btn': {
        title: 'Close Panel',
        description: 'Dismiss the Currently Open Side Panel',
        shortcutAction: 'escape',
    },
    'save-queue-btn': {
        title: 'Save Queue as Playlist',
        description: 'Create a New Playlist From Current Queue Tracks',
    },
    'add-to-playlist-queue-btn': {
        title: 'Add Queue to Playlist',
        description: 'Append Queued Tracks to an Existing Playlist',
    },
    'clear-queue-btn': {
        title: 'Clear Queue',
        description: 'Remove Upcoming Tracks From the Playback Queue',
    },
};

const ROUTE_DESCRIPTIONS: Record<string, { description: string; shortcutAction?: string }> = {
    '/': { description: 'View Personalized Picks, Recent Plays, and Editorial Highlights' },
    '/discover': { description: 'Browse Curated Playlists, Genre Feeds, and Spotlight Albums' },
    '/podcasts': { description: 'Search and Play Podcasts From RSS Feeds or Collections' },
    '/unreleased': { description: 'Explore Community Unreleased Artist Tracker Sheets' },
    '/parties': { description: 'Join or Host Synchronized Real-Time Listening Parties' },
    '/library': { description: 'Access Your Saved Playlists, Liked Songs, Albums, Artists, and Local Files' },
    '/recent': { description: 'Review Your Chronological Track and Album Listening History' },
    '/settings': { description: 'Configure Appearance, Audio, Equalizer, Scrobbling, Downloads, and Servers' },
    '/about': { description: 'Read Legal Notes, App Downloads, Contributors, and Project Links' },
    '/download': { description: 'Download Native Desktop and Mobile Apps for Your Device' },
    '/account': { description: 'Manage Account Sign-In, Profile, and Library Cloud Sync' },
    '/donate': { description: 'Support Ongoing Server and Development Costs' },
};

function resolveSettingItemMeta(target: HTMLElement): { label: string; description: string } {
    const row = target.closest('.setting-item');
    if (!row) return { label: '', description: '' };
    const label = normalize(row.querySelector(':scope > .info > .label')?.textContent);
    const description = normalize(row.querySelector(':scope > .info > .description')?.textContent);
    return { label, description };
}

function resolveStaticClassEntry(
    el: HTMLElement,
    getShortcut: (action: string) => ShortcutBinding | null
): TooltipMeta | null {
    // Play/Pause button (bar & fullscreen)
    if (el.matches('.play-pause-btn')) {
        const label = normalize(el.getAttribute('aria-label')) || normalize(el.dataset.tooltip) || 'Play';
        const shortcut = getShortcut('playPause');
        return {
            title: label,
            description: label.toLowerCase().includes('pause')
                ? 'Pause Current Audio or Video Playback'
                : 'Resume or Start Playing the Active Track',
            shortcutKeys: getShortcutKeys(shortcut),
            ariaKeyshortcuts: formatShortcutAria(shortcut),
        };
    }

    // Track/Card like & menu & play buttons
    if (el.matches('.card-play-btn')) {
        const cardTitle = normalize(el.closest('.card')?.querySelector('.card-title a')?.textContent);
        return {
            title: cardTitle ? `Play ${cardTitle}` : 'Play',
            description: 'Start Playing This Collection From the Beginning',
        };
    }
    if (el.matches('.card-menu-btn')) {
        return {
            title: 'More Options',
            description: 'Open Context Menu to Queue, Save, Download, or Block',
        };
    }
    if (el.matches('.track-play-btn')) {
        const trackTitle = normalize(el.closest('.track-item')?.querySelector('.title-text, .track-title')?.textContent);
        return {
            title: trackTitle ? `Play ${trackTitle}` : 'Play Track',
            description: 'Play This Track Now',
        };
    }
    if (el.matches('.track-menu-btn')) {
        return {
            title: 'Track Options',
            description: 'Open Queue, Playlist, Info, Download, and Block Actions',
        };
    }
    if (el.matches('.like-btn, .queue-like-btn')) {
        const active = el.classList.contains('active');
        return {
            title: active ? 'Remove From Library' : 'Save to Library',
            description: active
                ? 'Remove This Item From Your Saved Library'
                : 'Save This Item to Your Liked Library',
        };
    }
    if (el.matches('.queue-move-up-btn')) {
        return { title: 'Move Up', description: 'Move This Track Earlier in the Queue' };
    }
    if (el.matches('.queue-move-down-btn')) {
        return { title: 'Move Down', description: 'Move This Track Later in the Queue' };
    }
    if (el.matches('.queue-remove-btn')) {
        return { title: 'Remove From Queue', description: 'Drop This Track From the Upcoming Queue' };
    }
    if (el.matches('.search-clear-btn')) {
        return { title: 'Clear', description: 'Reset the Current Search or Filter Query' };
    }
    if (el.matches('.modal-x, .close-modal-btn')) {
        const esc = getShortcut('escape');
        return {
            title: 'Close',
            description: 'Dismiss This Dialog',
            shortcutKeys: getShortcutKeys(esc),
            ariaKeyshortcuts: formatShortcutAria(esc),
        };
    }

    // Tabs
    if (el.matches('[role="tab"]')) {
        const label = normalize(el.textContent) || normalize(el.getAttribute('aria-label'));
        if (!label) return null;
        return {
            title: label,
            description: `Switch to the ${label} Section`,
            shortcutKeys: ['←', '→'],
        };
    }

    // Theme picker buttons
    if (el.matches('.theme-option')) {
        const label = normalize(el.textContent) || normalize(el.dataset.theme);
        return {
            title: `${label} Theme`,
            description: `Apply the ${label} Color Palette Immediately`,
        };
    }

    // Filter chips & browse genre tiles
    if (el.matches('.filter-chip')) {
        const label = normalize(el.textContent);
        return {
            title: label,
            description: `Filter Results to ${label}`,
        };
    }
    if (el.matches('.tile')) {
        const label = normalize(el.textContent);
        return {
            title: label,
            description: `Explore Curated Music in ${label}`,
        };
    }

    // Row links (About / Account rows)
    if (el.matches('.row-link')) {
        const title = normalize(el.querySelector('.row-link-title')?.textContent);
        const subtitle = normalize(el.querySelector('.row-link-subtitle')?.textContent);
        if (title) {
            return {
                title,
                description: subtitle || `Open ${title}`,
            };
        }
    }

    // Navigation links
    if (el.matches('.nav-item a, .mobile-nav-item, .topbar-brand')) {
        const href = el.getAttribute('href') || '';
        const label = normalize(el.querySelector('span')?.textContent) || normalize(el.getAttribute('aria-label'));
        const route = ROUTE_DESCRIPTIONS[href];
        if (label) {
            const shortcut = route?.shortcutAction ? getShortcut(route.shortcutAction) : null;
            return {
                title: label,
                description: route?.description || `Open ${label}`,
                shortcutKeys: shortcut ? getShortcutKeys(shortcut) : undefined,
                ariaKeyshortcuts: shortcut ? formatShortcutAria(shortcut) : undefined,
            };
        }
    }

    // Custom selects & color swatches
    if (el.matches('.mono-select-trigger')) {
        const setting = resolveSettingItemMeta(el);
        const label = setting.label || normalize(el.getAttribute('aria-label')) || 'Select Option';
        return {
            title: label,
            description: setting.description || `Open Dropdown to Choose ${label}`,
        };
    }
    if (el.matches('.mono-color-swatch')) {
        const label = normalize(el.getAttribute('aria-label')) || normalize(el.dataset.tooltip) || 'Pick Color';
        return {
            title: label,
            description: 'Open Color Picker to Customize Swatch Value',
        };
    }

    // Toggle switches & settings controls
    if (el.matches('.toggle-switch, .toggle-switch input[type="checkbox"]')) {
        const setting = resolveSettingItemMeta(el);
        const checkbox = el.matches('input') ? (el as HTMLInputElement) : el.querySelector('input[type="checkbox"]');
        const label = setting.label || normalize(checkbox?.getAttribute('aria-label')) || 'Toggle Setting';
        const stateText = checkbox && 'checked' in checkbox && checkbox.checked ? 'Enabled' : 'Disabled';
        return {
            title: label,
            description: setting.description
                ? `${setting.description} (${stateText})`
                : `Toggle Setting (${stateText})`,
        };
    }

    if (el.matches('#page-settings .setting-item :is(input, textarea)')) {
        const setting = resolveSettingItemMeta(el);
        if (setting.label) {
            return {
                title: setting.label,
                description: setting.description || `Edit ${setting.label}`,
            };
        }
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
    const explicitDescription = normalize(target.dataset.tooltipDescription);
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

    const description = explicitDescription || mergedIdEntry?.description || dynamicClassEntry?.description || '';
    const actionKey = explicitShortcutAction || mergedIdEntry?.shortcutAction;
    const boundShortcut = actionKey ? getShortcut(actionKey) : null;

    const shortcutKeys = boundShortcut
        ? getShortcutKeys(boundShortcut)
        : explicitShortcutRaw
          ? explicitShortcutRaw.split('+').map((k) => k.trim()).filter(Boolean)
          : mergedIdEntry?.shortcut || dynamicClassEntry?.shortcutKeys;

    const ariaKeyshortcuts =
        formatShortcutAria(boundShortcut) || mergedIdEntry?.ariaKeyshortcuts || dynamicClassEntry?.ariaKeyshortcuts;

    return {
        title,
        ...(description ? { description } : {}),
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
        'button, a[href], [role="button"], [role="slider"], input[type="range"], input[type="checkbox"], [data-shortcut-action]'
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
