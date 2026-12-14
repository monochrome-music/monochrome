import { EditorsPicksSourceRow } from '../panels/EditorsPicksSourceRow';
import { RomajiRow } from '../panels/RomajiRow';
import { SidebarItems } from '../panels/SidebarItems';
import type { SettingsTab } from '../types';

export const interfaceTab: SettingsTab = {
    id: 'interface',
    label: 'Interface',
    groups: [
        {
            title: 'Home Page',
            items: [
                {
                    kind: 'toggle',
                    setting: 'homeRecommendedSongs',
                    label: 'Show Recommended Songs',
                    description: 'Show recommended songs on the home page',
                },
                {
                    kind: 'toggle',
                    setting: 'homeRecommendedAlbums',
                    label: 'Show Recommended Albums',
                    description: 'Show recommended albums on the home page',
                },
                {
                    kind: 'toggle',
                    setting: 'homeRecommendedArtists',
                    label: 'Show Recommended Artists',
                    description: 'Show recommended artists on the home page',
                },
                {
                    kind: 'toggle',
                    setting: 'homeJumpBackIn',
                    label: 'Show Jump Back In',
                    description: 'Show recent albums, playlists and mixes',
                },
                {
                    kind: 'toggle',
                    setting: 'homeEditorsPicks',
                    label: "Show Editor's Picks",
                    description: 'Show curated album picks',
                },
                {
                    kind: 'toggle',
                    setting: 'homeShuffleEditorsPicks',
                    label: "Shuffle Editor's Picks",
                    description: 'Randomize the order on each load',
                },
                {
                    kind: 'custom',
                    label: "Editor's Picks Source",
                    description: "Which editor's picks list to show",
                    Component: EditorsPicksSourceRow,
                },
            ],
        },
        {
            title: 'Cards & Tracks',
            items: [
                {
                    kind: 'toggle',
                    setting: 'compactArtistCards',
                    label: 'Compact Artists',
                    description: 'Show artist cards in a compact horizontal layout',
                },
                {
                    kind: 'toggle',
                    setting: 'compactAlbumCards',
                    label: 'Compact Albums',
                    description: 'Show album cards in a compact horizontal layout',
                },
                {
                    kind: 'toggle',
                    setting: 'showQualityBadges',
                    label: 'Show Quality Badges',
                    description: 'Show the playing format (e.g. FLAC 16/44.1)',
                },
                {
                    kind: 'toggle',
                    setting: 'useAlbumReleaseYear',
                    label: 'Album Release Year',
                    description: 'Show the original album year instead of the track date',
                },
                {
                    kind: 'toggle',
                    setting: 'likeAlbumTracks',
                    label: 'Like Album Tracks',
                    description: 'Add every song to Liked Songs when you like an album',
                },
            ],
        },
        {
            title: 'Now Playing',
            items: [
                {
                    kind: 'select',
                    setting: 'nowPlayingMode',
                    label: 'Album Art Click Action',
                    description: 'What opens when you click the player album art',
                    options: [
                        { value: 'album', label: 'Go to Album' },
                        { value: 'cover', label: 'Fullscreen Mode' },
                        { value: 'lyrics', label: 'Lyrics Panel' },
                    ],
                },
                {
                    kind: 'custom',
                    label: 'Romaji Lyrics',
                    description: 'Show Japanese lyrics in Latin characters',
                    Component: RomajiRow,
                },
            ],
        },
        {
            title: 'Navigation',
            items: [
                {
                    kind: 'toggle',
                    setting: 'closeModalsOnNavigation',
                    label: 'Close Panels on Navigation',
                    description: 'Close modals, lyrics and queue when changing pages',
                },
                {
                    kind: 'toggle',
                    setting: 'interceptBackToCloseModals',
                    label: 'Back Closes Panels First',
                    description: 'Pressing back closes open panels before navigating',
                },
            ],
        },
        {
            title: 'Sidebar',
            items: [
                {
                    kind: 'custom',
                    label: 'Sidebar Items',
                    description: 'Choose which links show in the sidebar and drag to reorder them',
                    keywords: 'home library recent unreleased donate settings about discord parties github order',
                    Component: SidebarItems,
                },
            ],
        },
        {
            title: 'Notifications',
            items: [
                {
                    kind: 'toggle',
                    setting: 'donationPrompts',
                    label: 'Donation Reminders',
                    description: 'Occasionally invite you to support Monochrome',
                },
            ],
        },
    ],
};
