import { DEV_MODE_DEFAULT_URL } from '@/engine/storage/settings-schema';
import { AboutRow } from '../panels/AboutRow';
import { AccountRow } from '../panels/AccountRow';
import { BlockedContentRow } from '../panels/BlockedContent';
import { ClearCloudDataRow, ResetLocalDataRow } from '../panels/DangerZone';
import { ClearCacheRow, LibraryBackupRow, SettingsBackupRow } from '../panels/DataBackup';
import { ShortcutsRow } from '../panels/ShortcutsRow';
import type { SettingsTab } from '../types';

export const systemTab: SettingsTab = {
    id: 'system',
    label: 'System',
    groups: [
        {
            title: 'Account',
            items: [
                {
                    kind: 'custom',
                    label: 'Account',
                    description: 'Sign in to sync your library',
                    keywords: 'sign in out sync cloud discord google github',
                    Component: AccountRow,
                },
            ],
        },
        {
            title: 'General',
            items: [
                {
                    kind: 'custom',
                    label: 'Keyboard Shortcuts',
                    description: 'View and customize keyboard shortcuts',
                    keywords: 'keys hotkeys bindings',
                    Component: ShortcutsRow,
                },
                {
                    kind: 'toggle',
                    setting: 'pwaAutoUpdate',
                    label: 'Auto-Update App',
                    description: 'Reload automatically when a new version is available',
                },
                {
                    kind: 'toggle',
                    setting: 'analytics',
                    label: 'Analytics',
                    description: 'Send anonymous usage data to help improve the app',
                },
            ],
        },
        {
            title: 'Data',
            items: [
                {
                    kind: 'custom',
                    label: 'Library Backup',
                    description: 'Export or import your library and history as JSON',
                    keywords: 'export import',
                    Component: LibraryBackupRow,
                },
                {
                    kind: 'custom',
                    label: 'Settings Backup',
                    description: 'Export or import all app settings as JSON',
                    keywords: 'export import',
                    Component: SettingsBackupRow,
                },
                {
                    kind: 'custom',
                    label: 'Cache',
                    description: 'Stores API responses to reduce requests',
                    keywords: 'clear cache',
                    Component: ClearCacheRow,
                },
                {
                    kind: 'custom',
                    label: 'Blocked Content',
                    description: 'Artists, albums and tracks hidden from recommendations',
                    keywords: 'block unblock hide',
                    Component: BlockedContentRow,
                },
            ],
        },
        {
            title: 'Debug',
            items: [
                {
                    kind: 'select',
                    setting: 'sourceLock',
                    label: 'Lock Source',
                    description: "Only try one source and fail if it doesn't have the track",
                    options: [
                        { value: '', label: 'Auto' },
                        { value: 'newapi', label: 'newapi' },
                        { value: 'fallback', label: 'fallback' },
                        { value: 'fallback2', label: 'fallback2' },
                        { value: 'index', label: 'index' },
                    ],
                },
                {
                    kind: 'toggle',
                    setting: 'devMode',
                    label: 'Dev Mode',
                    description: 'Route all API requests through a local catalog API server',
                },
                {
                    kind: 'text',
                    setting: 'devModeUrl',
                    label: 'Dev Mode API URL',
                    description: 'URL of your local catalog API',
                    placeholder: DEV_MODE_DEFAULT_URL,
                    showWhen: [{ setting: 'devMode', equals: true }],
                },
            ],
        },
        {
            title: 'Danger Zone',
            items: [
                {
                    kind: 'custom',
                    label: 'Reset Local Data',
                    description: 'Clear all local storage and cache',
                    keywords: 'clear delete wipe',
                    Component: ResetLocalDataRow,
                },
                {
                    kind: 'custom',
                    label: 'Clear Cloud Data',
                    description: 'Delete all your data from the cloud',
                    keywords: 'delete account sync',
                    Component: ClearCloudDataRow,
                },
            ],
        },
        {
            title: 'About',
            items: [
                {
                    kind: 'custom',
                    label: 'About Monochrome',
                    description: 'Version and source code',
                    keywords: 'version github',
                    Component: AboutRow,
                },
            ],
        },
    ],
};
