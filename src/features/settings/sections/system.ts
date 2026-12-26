import { isDesktop } from '@/engine/desktop';
import { DEV_MODE_DEFAULT_URL } from '@/engine/storage/settings-schema';
import { AboutRow } from '../panels/AboutRow';
import { AccountRow } from '../panels/AccountRow';
import { BlockedContentRow } from '../panels/BlockedContent';
import { ClearCloudDataRow, ResetLocalDataRow } from '../panels/DangerZone';
import { ClearCacheRow, LibraryBackupRow, SettingsBackupRow } from '../panels/DataBackup';
import { ShortcutsRow } from '../panels/ShortcutsRow';
import { literal } from '../label';
import type { SettingsTab } from '../types';
import { CustomDatabaseRow } from '../panels/CustomDatabaseRow';
import { UpdateRow } from '../panels/UpdateRow';

export const systemTab: SettingsTab = {
    id: 'system',
    label: 'settings.tabs.system',
    groups: [
        {
            title: 'settings.system.groups.account',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.system.account.label',
                    description: 'settings.system.account.description',
                    keywords: 'settings.system.account.keywords',
                    Component: AccountRow,
                },
            ],
        },
        {
            title: 'settings.system.groups.general',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.system.shortcuts.label',
                    description: 'settings.system.shortcuts.description',
                    keywords: 'settings.system.shortcuts.keywords',
                    Component: ShortcutsRow,
                },
                ...(isDesktop()
                    ? [
                          {
                              kind: 'custom' as const,
                              label: 'settings.system.about.check' as const,
                              keywords: 'settings.system.about.keywords' as const,
                              Component: UpdateRow,
                          },
                      ]
                    : []),
                {
                    kind: 'toggle',
                    setting: 'pwaAutoUpdate',
                    label: 'settings.system.pwaAutoUpdate.label',
                    description: 'settings.system.pwaAutoUpdate.description',
                },
                {
                    kind: 'toggle',
                    setting: 'analytics',
                    label: 'settings.system.analytics.label',
                    description: 'settings.system.analytics.description',
                },
            ],
        },
        {
            title: 'settings.system.groups.data',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.system.libraryBackup.label',
                    description: 'settings.system.libraryBackup.description',
                    keywords: 'settings.system.libraryBackup.keywords',
                    Component: LibraryBackupRow,
                },
                {
                    kind: 'custom',
                    label: 'settings.system.settingsBackup.label',
                    description: 'settings.system.settingsBackup.description',
                    keywords: 'settings.system.settingsBackup.keywords',
                    Component: SettingsBackupRow,
                },
                {
                    kind: 'custom',
                    label: 'settings.system.customDatabase.label',
                    description: 'settings.system.customDatabase.description',
                    keywords: 'settings.system.customDatabase.keywords',
                    Component: CustomDatabaseRow,
                },
                {
                    kind: 'custom',
                    label: 'settings.system.cache.label',
                    description: 'settings.system.cache.description',
                    keywords: 'settings.system.cache.keywords',
                    Component: ClearCacheRow,
                },
                {
                    kind: 'custom',
                    label: 'settings.system.blockedContent.label',
                    description: 'settings.system.blockedContent.description',
                    keywords: 'settings.system.blockedContent.keywords',
                    Component: BlockedContentRow,
                },
            ],
        },
        {
            title: 'settings.system.groups.debug',
            items: [
                {
                    kind: 'select',
                    setting: 'sourceLock',
                    label: 'settings.system.sourceLock.label',
                    description: 'settings.system.sourceLock.description',
                    options: [
                        { value: '', label: 'settings.system.sourceLock.options.auto' },
                        { value: 'newapi', label: literal('Source 1') },
                        { value: 'fallback', label: literal('Source 2') },
                        { value: 'fallback2', label: literal('Source 3') },
                        { value: 'index', label: literal('Source 4') },
                    ],
                },
                {
                    kind: 'toggle',
                    setting: 'mdbMetadata',
                    label: 'settings.system.mdbMetadata.label',
                    description: 'settings.system.mdbMetadata.description',
                },
                {
                    kind: 'toggle',
                    setting: 'devMode',
                    label: 'settings.system.devMode.label',
                    description: 'settings.system.devMode.description',
                },
                {
                    kind: 'text',
                    setting: 'devModeUrl',
                    label: 'settings.system.devModeUrl.label',
                    description: 'settings.system.devModeUrl.description',
                    placeholder: literal(DEV_MODE_DEFAULT_URL),
                    showWhen: [{ setting: 'devMode', equals: true }],
                },
            ],
        },
        {
            title: 'settings.system.groups.dangerZone',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.system.resetLocalData.label',
                    description: 'settings.system.resetLocalData.description',
                    keywords: 'settings.system.resetLocalData.keywords',
                    Component: ResetLocalDataRow,
                },
                {
                    kind: 'custom',
                    label: 'settings.system.clearCloudData.label',
                    description: 'settings.system.clearCloudData.description',
                    keywords: 'settings.system.clearCloudData.keywords',
                    Component: ClearCloudDataRow,
                },
            ],
        },
        {
            title: 'settings.system.groups.about',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.system.about.label',
                    description: 'settings.system.about.description',
                    keywords: 'settings.system.about.keywords',
                    Component: AboutRow,
                },
            ],
        },
    ],
};
