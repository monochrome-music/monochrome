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
import type { SettingsTab } from '../types';

const QUALITY_OPTIONS = [
    { value: 'LOSSLESS', label: 'Lossless' },
    { value: 'HIGH', label: 'High' },
    { value: 'LOW', label: 'Low' },
    ...Object.entries(CUSTOM_FORMATS).map(([value, format]) => ({ value, label: format.displayName })),
];

const zipOnly = 'zip archive playlist';

export const downloadsTab: SettingsTab = {
    id: 'downloads',
    label: 'Downloads',
    groups: [
        {
            title: 'Quality',
            items: [
                {
                    kind: 'select',
                    setting: 'downloadQuality',
                    label: 'Download Quality',
                    description: 'Quality for track downloads',
                    keywords: 'mp3 ogg opus aac flac format',
                    options: QUALITY_OPTIONS,
                },
                {
                    kind: 'select',
                    setting: 'losslessContainer',
                    label: 'Lossless Container',
                    description: 'Container format for lossless downloads',
                    keywords: 'flac alac apple',
                    options: [
                        { value: 'flac', label: 'FLAC' },
                        { value: 'alac', label: 'Apple Lossless (ALAC)' },
                        { value: 'nochange', label: "Don't change" },
                    ],
                    showWhen: [{ setting: 'downloadQuality', equals: 'LOSSLESS' }],
                },
                {
                    kind: 'text',
                    setting: 'coverArtSize',
                    label: 'Cover Art Size',
                    description: 'Size of downloaded and embedded cover art',
                    placeholder: '1280x1280',
                },
            ],
        },
        {
            title: 'Bulk Downloads',
            items: [
                {
                    kind: 'custom',
                    label: 'Bulk Download Method',
                    description: 'How multiple tracks are saved',
                    keywords: 'zip folder local individual',
                    Component: BulkMethodRow,
                },
                {
                    kind: 'custom',
                    label: 'Remember Last Folder',
                    description: 'Reset saved folder',
                    Component: RememberFolderRow,
                },
                {
                    kind: 'custom',
                    label: 'Single Downloads to Folder',
                    description: 'Save single tracks to the folder instead of the browser',
                    Component: SinglesToFolderRow,
                },
                {
                    kind: 'custom',
                    label: 'Force ZIP as Blob',
                    description: 'Build ZIPs in memory',
                    Component: ForceZipBlobRow,
                },
            ],
        },
        {
            title: 'File Naming',
            items: [
                {
                    kind: 'custom',
                    label: 'Filename Template',
                    keywords: 'tokens track number artist title',
                    Component: FilenameTemplateRow,
                },
                {
                    kind: 'custom',
                    label: 'Folder Template',
                    keywords: 'tokens album artist year',
                    Component: FolderTemplateRow,
                },
                {
                    kind: 'toggle',
                    setting: 'playlistSeparateDiscs',
                    label: 'Separate Discs',
                    description: 'Put multi-disc releases in Disc folders',
                },
            ],
        },
        {
            title: 'Metadata & Extras',
            items: [
                {
                    kind: 'custom',
                    label: 'Write Artists Separately',
                    description: 'Write each artist as its own tag',
                    Component: WriteArtistsSeparatelyRow,
                },
                {
                    kind: 'toggle',
                    setting: 'lyricsWithDownloads',
                    label: 'Download Lyrics',
                    description: 'Include .lrc files',
                },
                {
                    kind: 'toggle',
                    setting: 'playlistIncludeCover',
                    label: 'Include Cover File',
                    description: 'Include cover.jpg',
                },
            ],
        },
        {
            title: 'Playlist Files',
            items: [
                {
                    kind: 'toggle',
                    setting: 'playlistGenerateM3u',
                    label: 'Generate M3U',
                    description: 'Include an M3U playlist',
                    keywords: zipOnly,
                },
                {
                    kind: 'toggle',
                    setting: 'playlistGenerateM3u8',
                    label: 'Generate M3U8',
                    description: 'Include an extended M3U8 playlist',
                    keywords: zipOnly,
                },
                {
                    kind: 'toggle',
                    setting: 'playlistGenerateCue',
                    label: 'Generate CUE',
                    description: 'Include a CUE sheet for albums',
                    keywords: zipOnly,
                },
                {
                    kind: 'toggle',
                    setting: 'playlistGenerateNfo',
                    label: 'Generate NFO',
                    description: 'Include an NFO info file',
                    keywords: zipOnly,
                },
                {
                    kind: 'toggle',
                    setting: 'playlistGenerateJson',
                    label: 'Generate JSON',
                    description: 'Include a JSON metadata file',
                    keywords: zipOnly,
                },
                {
                    kind: 'toggle',
                    setting: 'playlistRelativePaths',
                    label: 'Relative Paths',
                    description: 'Use relative paths in playlist files',
                },
            ],
        },
    ],
};
