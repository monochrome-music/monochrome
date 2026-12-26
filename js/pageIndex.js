// Every page and tab that can be opened by name. The command palette and the keyboard shortcuts share this list.
import { navigate } from './navigation.js';
import {
    SVG_ARCHIVE,
    SVG_CHART,
    SVG_DOWNLOAD,
    SVG_HAND_HEART,
    SVG_HISTORY,
    SVG_HOUSE,
    SVG_INFO,
    SVG_LIBRARY,
    SVG_MENU,
    SVG_PODCAST,
    SVG_SEARCH,
    SVG_SETTINGS,
    SVG_USER,
    SVG_USERS,
} from './icons.js';

/** `shortcut` names the action in keyboardShortcuts that opens the page. */
const PAGES = [
    {
        id: 'home',
        label: 'Home',
        path: '/',
        icon: SVG_HOUSE,
        shortcut: 'openHome',
        keywords: ['main', 'start', 'charts', 'trending', 'new'],
    },
    {
        id: 'search',
        label: 'Search and Genres',
        path: '/search',
        icon: SVG_SEARCH,
        shortcut: 'openSearch',
        keywords: ['browse', 'discover', 'explore'],
    },
    { id: 'library', label: 'Library', path: '/library', icon: SVG_LIBRARY, keywords: ['collection', 'favorites'] },
    {
        id: 'recent',
        label: 'Recently Played',
        path: '/recent',
        icon: SVG_HISTORY,
        shortcut: 'openRecent',
        keywords: ['history'],
    },
    {
        id: 'stats',
        label: 'Listening Stats',
        path: '/stats',
        icon: SVG_CHART,
        shortcut: 'openStats',
        keywords: ['statistics', 'top', 'most played', 'wrapped', 'recap'],
    },
    {
        id: 'podcasts',
        label: 'Podcasts',
        path: '/podcasts',
        icon: SVG_PODCAST,
        shortcut: 'openPodcasts',
        keywords: ['shows', 'episodes'],
    },
    {
        id: 'unreleased',
        label: 'Unreleased',
        path: '/unreleased',
        icon: SVG_ARCHIVE,
        shortcut: 'openUnreleased',
        keywords: ['upcoming', 'tracker', 'leaks'],
    },
    {
        id: 'parties',
        label: 'Parties',
        path: '/parties',
        icon: SVG_USERS,
        shortcut: 'openParties',
        keywords: ['listen together', 'room'],
    },
    {
        id: 'account',
        label: 'Account',
        path: '/account',
        icon: SVG_USER,
        shortcut: 'openAccount',
        keywords: ['sign in', 'log in', 'login', 'sync', 'connect'],
    },
    {
        id: 'settings',
        label: 'Settings',
        path: '/settings',
        icon: SVG_SETTINGS,
        shortcut: 'openSettings',
        keywords: ['preferences', 'config', 'options'],
    },
    { id: 'more', label: 'More', path: '/me', icon: SVG_MENU, keywords: ['menu', 'all pages'] },
    { id: 'about', label: 'About', path: '/about', icon: SVG_INFO, keywords: ['version', 'credits'] },
    { id: 'donate', label: 'Donate', path: '/donate', icon: SVG_HAND_HEART, keywords: ['support', 'contribute'] },
    {
        id: 'download',
        label: 'Get the App',
        path: '/download',
        icon: SVG_DOWNLOAD,
        keywords: ['download', 'android', 'ios', 'windows', 'macos', 'linux', 'desktop', 'mobile'],
    },
];

/** What the tabs of a page are also known as. The tabs themselves come from the page, so new ones are found too. */
const TAB_DETAILS = {
    'library-playlists': { shortcut: 'openPlaylists', keywords: ['folders', 'mixes', 'collection'] },
    'library-tracks': { shortcut: 'openLikedSongs', keywords: ['favorites', 'saved', 'tracks', 'hearts'] },
    'library-albums': { shortcut: 'openAlbums', keywords: ['saved', 'records'] },
    'library-artists': { shortcut: 'openArtists', keywords: ['saved', 'followed'] },
    'library-local': {
        shortcut: 'openLocalFiles',
        keywords: ['device', 'computer', 'offline', 'folder', 'flac', 'mp3', 'my music'],
    },
    'settings-appearance': { keywords: ['theme', 'look', 'color', 'font'] },
    'settings-audio': { keywords: ['equalizer', 'quality', 'gapless', 'sound'] },
    'settings-instances': { keywords: ['instances', 'api'] },
    'settings-system': { keywords: ['backup', 'cache', 'shortcuts', 'database'] },
};

function getTabs(pageId, pageLabel, getLabel) {
    const { path } = PAGES.find(({ id }) => id === pageId);
    return [...document.querySelectorAll(`#page-${pageId} [role="tablist"]:first-of-type > [data-tab]`)].map((tab) => {
        const id = `${pageId}-${tab.dataset.tab}`;
        const details = TAB_DETAILS[id] || {};
        return {
            id,
            label: getLabel(tab.textContent.trim()),
            description: pageLabel,
            path,
            tabId: tab.id,
            iconHTML: tab.querySelector('svg')?.outerHTML,
            shortcut: details.shortcut,
            keywords: [pageId, 'tab', ...(details.keywords || [])],
        };
    });
}

/** Lists the pages, with the tabs of a page right after it. */
export function getPages() {
    const tabs = {
        library: getTabs('library', 'Library', (label) => label),
        settings: getTabs('settings', 'Settings', (label) => `${label} Settings`),
    };
    return PAGES.flatMap((page) => [page, ...(tabs[page.id] || [])]);
}

export function openPage({ path, tabId }) {
    navigate(path);
    if (tabId) document.getElementById(tabId).click();
}
