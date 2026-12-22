import { EditorsPicksSourceRow } from '../panels/EditorsPicksSourceRow';
import { LyricsProviders } from '../panels/LyricsProviders';
import { RomajiRow } from '../panels/RomajiRow';
import { SidebarItems } from '../panels/SidebarItems';
import { LANGUAGES } from '@/i18n/languages';
import { literal } from '../label';
import type { SettingsTab } from '../types';

export const interfaceTab: SettingsTab = {
    id: 'interface',
    label: 'settings.tabs.interface',
    groups: [
        {
            title: 'settings.interface.groups.language',
            items: [
                {
                    kind: 'select',
                    setting: 'language',
                    label: 'common.language.label',
                    description: 'common.language.description',
                    keywords: 'settings.interface.language.keywords',
                    options: [
                        { value: 'auto', label: 'common.language.auto' },
                        ...LANGUAGES.map((language) => ({ value: language.code, label: literal(language.name) })),
                    ],
                },
            ],
        },
        {
            title: 'settings.interface.groups.homePage',
            items: [
                {
                    kind: 'toggle',
                    setting: 'homeRecommendedSongs',
                    label: 'settings.interface.homeRecommendedSongs.label',
                    description: 'settings.interface.homeRecommendedSongs.description',
                },
                {
                    kind: 'toggle',
                    setting: 'homeRecommendedAlbums',
                    label: 'settings.interface.homeRecommendedAlbums.label',
                    description: 'settings.interface.homeRecommendedAlbums.description',
                },
                {
                    kind: 'toggle',
                    setting: 'homeRecommendedArtists',
                    label: 'settings.interface.homeRecommendedArtists.label',
                    description: 'settings.interface.homeRecommendedArtists.description',
                },
                {
                    kind: 'toggle',
                    setting: 'homeJumpBackIn',
                    label: 'settings.interface.homeJumpBackIn.label',
                    description: 'settings.interface.homeJumpBackIn.description',
                },
                {
                    kind: 'toggle',
                    setting: 'homeEditorsPicks',
                    label: 'settings.interface.homeEditorsPicks.label',
                    description: 'settings.interface.homeEditorsPicks.description',
                },
                {
                    kind: 'toggle',
                    setting: 'homeShuffleEditorsPicks',
                    label: 'settings.interface.homeShuffleEditorsPicks.label',
                    description: 'settings.interface.homeShuffleEditorsPicks.description',
                },
                {
                    kind: 'custom',
                    label: 'settings.interface.editorsPicksSource.label',
                    description: 'settings.interface.editorsPicksSource.description',
                    Component: EditorsPicksSourceRow,
                },
            ],
        },
        {
            title: 'settings.interface.groups.cardsTracks',
            items: [
                {
                    kind: 'toggle',
                    setting: 'compactArtistCards',
                    label: 'settings.interface.compactArtistCards.label',
                    description: 'settings.interface.compactArtistCards.description',
                },
                {
                    kind: 'toggle',
                    setting: 'compactAlbumCards',
                    label: 'settings.interface.compactAlbumCards.label',
                    description: 'settings.interface.compactAlbumCards.description',
                },
                {
                    kind: 'toggle',
                    setting: 'showQualityBadges',
                    label: 'settings.interface.showQualityBadges.label',
                    description: 'settings.interface.showQualityBadges.description',
                },
                {
                    kind: 'toggle',
                    setting: 'useAlbumReleaseYear',
                    label: 'settings.interface.useAlbumReleaseYear.label',
                    description: 'settings.interface.useAlbumReleaseYear.description',
                },
                {
                    kind: 'toggle',
                    setting: 'likeAlbumTracks',
                    label: 'settings.interface.likeAlbumTracks.label',
                    description: 'settings.interface.likeAlbumTracks.description',
                },
            ],
        },
        {
            title: 'settings.interface.groups.nowPlaying',
            items: [
                {
                    kind: 'select',
                    setting: 'nowPlayingMode',
                    label: 'settings.interface.nowPlayingMode.label',
                    description: 'settings.interface.nowPlayingMode.description',
                    options: [
                        { value: 'album', label: 'settings.interface.nowPlayingMode.options.album' },
                        { value: 'cover', label: 'settings.interface.nowPlayingMode.options.cover' },
                        { value: 'lyrics', label: 'settings.interface.nowPlayingMode.options.lyrics' },
                    ],
                },
                {
                    kind: 'custom',
                    label: 'settings.interface.romaji.label',
                    description: 'settings.interface.romaji.description',
                    Component: RomajiRow,
                },
                {
                    kind: 'custom',
                    label: 'settings.interface.lyricsProviders.label',
                    description: 'settings.interface.lyricsProviders.description',
                    keywords: 'settings.interface.lyricsProviders.keywords',
                    Component: LyricsProviders,
                },
            ],
        },
        {
            title: 'settings.interface.groups.navigation',
            items: [
                {
                    kind: 'toggle',
                    setting: 'closeModalsOnNavigation',
                    label: 'settings.interface.closeModalsOnNavigation.label',
                    description: 'settings.interface.closeModalsOnNavigation.description',
                },
                {
                    kind: 'toggle',
                    setting: 'interceptBackToCloseModals',
                    label: 'settings.interface.interceptBackToCloseModals.label',
                    description: 'settings.interface.interceptBackToCloseModals.description',
                },
            ],
        },
        {
            title: 'settings.interface.groups.sidebar',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.interface.sidebarItems.label',
                    description: 'settings.interface.sidebarItems.description',
                    keywords: 'settings.interface.sidebarItems.keywords',
                    Component: SidebarItems,
                },
            ],
        },
        {
            title: 'settings.interface.groups.notifications',
            items: [
                {
                    kind: 'toggle',
                    setting: 'donationPrompts',
                    label: 'settings.interface.donationPrompts.label',
                    description: 'settings.interface.donationPrompts.description',
                },
            ],
        },
    ],
};
