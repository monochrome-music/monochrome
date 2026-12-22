import { CUSTOM_FORMATS } from '@/engine/downloads/formats';
import {
    BulkMethodRow,
    FilenameTemplateRow,
    FolderTemplateRow,
    ForceZipBlobRow,
    RememberFolderRow,
    SinglesToFolderRow,
    WriteArtistsSeparatelyRow,
} from '../panels/DownloadPrefs';
import { DownloadsFolderRow, MediaFolderRow } from '../panels/FolderPrefs';
import { literal } from '../label';
import type { SettingOption, SettingsTab } from '../types';

const QUALITY_OPTIONS: SettingOption[] = [
    { value: 'LOSSLESS', label: 'settings.quality.lossless' },
    { value: 'HIGH', label: 'settings.quality.high' },
    { value: 'LOW', label: 'settings.quality.low' },
    ...Object.entries(CUSTOM_FORMATS).map(([value, format]) => ({ value, label: literal(format.displayName) })),
];

const zipOnly = 'settings.downloads.playlistFiles.keywords';

export const downloadsTab: SettingsTab = {
    id: 'downloads',
    label: 'settings.tabs.downloads',
    groups: [
        {
            title: 'settings.downloads.groups.quality',
            items: [
                {
                    kind: 'select',
                    setting: 'downloadQuality',
                    label: 'settings.downloads.downloadQuality.label',
                    description: 'settings.downloads.downloadQuality.description',
                    keywords: 'settings.downloads.downloadQuality.keywords',
                    options: QUALITY_OPTIONS,
                },
                {
                    kind: 'select',
                    setting: 'losslessContainer',
                    label: 'settings.downloads.losslessContainer.label',
                    description: 'settings.downloads.losslessContainer.description',
                    keywords: 'settings.downloads.losslessContainer.keywords',
                    options: [
                        { value: 'flac', label: literal('FLAC') },
                        { value: 'alac', label: literal('Apple Lossless (ALAC)') },
                        { value: 'nochange', label: 'settings.downloads.losslessContainer.options.nochange' },
                    ],
                    showWhen: [{ setting: 'downloadQuality', equals: 'LOSSLESS' }],
                },
                {
                    kind: 'text',
                    setting: 'coverArtSize',
                    label: 'settings.downloads.coverArtSize.label',
                    description: 'settings.downloads.coverArtSize.description',
                    placeholder: literal('1280x1280'),
                },
            ],
        },
        {
            title: 'settings.downloads.groups.folders',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.downloads.folders.downloads.label',
                    keywords: 'settings.downloads.folders.keywords',
                    Component: DownloadsFolderRow,
                },
                {
                    kind: 'custom',
                    label: 'settings.downloads.folders.media.label',
                    keywords: 'settings.downloads.folders.keywords',
                    Component: MediaFolderRow,
                },
            ],
        },
        {
            title: 'settings.downloads.groups.bulkDownloads',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.downloads.bulkMethod.label',
                    description: 'settings.downloads.bulkMethod.description',
                    keywords: 'settings.downloads.bulkMethod.keywords',
                    Component: BulkMethodRow,
                },
                {
                    kind: 'custom',
                    label: 'settings.downloads.rememberFolder.label',
                    description: 'settings.downloads.rememberFolder.description',
                    Component: RememberFolderRow,
                },
                {
                    kind: 'custom',
                    label: 'settings.downloads.singlesToFolder.label',
                    description: 'settings.downloads.singlesToFolder.description',
                    Component: SinglesToFolderRow,
                },
                {
                    kind: 'custom',
                    label: 'settings.downloads.forceZipBlob.label',
                    description: 'settings.downloads.forceZipBlob.description',
                    Component: ForceZipBlobRow,
                },
            ],
        },
        {
            title: 'settings.downloads.groups.fileNaming',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.downloads.filenameTemplate.label',
                    keywords: 'settings.downloads.filenameTemplate.keywords',
                    Component: FilenameTemplateRow,
                },
                {
                    kind: 'custom',
                    label: 'settings.downloads.folderTemplate.label',
                    keywords: 'settings.downloads.folderTemplate.keywords',
                    Component: FolderTemplateRow,
                },
                {
                    kind: 'toggle',
                    setting: 'playlistSeparateDiscs',
                    label: 'settings.downloads.playlistSeparateDiscs.label',
                    description: 'settings.downloads.playlistSeparateDiscs.description',
                },
            ],
        },
        {
            title: 'settings.downloads.groups.metadataExtras',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.downloads.writeArtistsSeparately.label',
                    description: 'settings.downloads.writeArtistsSeparately.description',
                    Component: WriteArtistsSeparatelyRow,
                },
                {
                    kind: 'toggle',
                    setting: 'lyricsWithDownloads',
                    label: 'settings.downloads.lyricsWithDownloads.label',
                    description: 'settings.downloads.lyricsWithDownloads.description',
                },
                {
                    kind: 'toggle',
                    setting: 'playlistIncludeCover',
                    label: 'settings.downloads.playlistIncludeCover.label',
                    description: 'settings.downloads.playlistIncludeCover.description',
                },
            ],
        },
        {
            title: 'settings.downloads.groups.playlistFiles',
            items: [
                {
                    kind: 'toggle',
                    setting: 'playlistGenerateM3u',
                    label: 'settings.downloads.playlistGenerateM3u.label',
                    description: 'settings.downloads.playlistGenerateM3u.description',
                    keywords: zipOnly,
                },
                {
                    kind: 'toggle',
                    setting: 'playlistGenerateM3u8',
                    label: 'settings.downloads.playlistGenerateM3u8.label',
                    description: 'settings.downloads.playlistGenerateM3u8.description',
                    keywords: zipOnly,
                },
                {
                    kind: 'toggle',
                    setting: 'playlistGenerateCue',
                    label: 'settings.downloads.playlistGenerateCue.label',
                    description: 'settings.downloads.playlistGenerateCue.description',
                    keywords: zipOnly,
                },
                {
                    kind: 'toggle',
                    setting: 'playlistGenerateNfo',
                    label: 'settings.downloads.playlistGenerateNfo.label',
                    description: 'settings.downloads.playlistGenerateNfo.description',
                    keywords: zipOnly,
                },
                {
                    kind: 'toggle',
                    setting: 'playlistGenerateJson',
                    label: 'settings.downloads.playlistGenerateJson.label',
                    description: 'settings.downloads.playlistGenerateJson.description',
                    keywords: zipOnly,
                },
                {
                    kind: 'toggle',
                    setting: 'playlistRelativePaths',
                    label: 'settings.downloads.playlistRelativePaths.label',
                    description: 'settings.downloads.playlistRelativePaths.description',
                },
            ],
        },
    ],
};
