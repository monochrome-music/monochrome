import { FolderPlus, Keyboard, Palette, Pencil, Search, Trash2, Upload, User } from 'lucide-react';
import { getMyProfile } from '@/engine/accounts/profile';
import { clearEntityCache } from '@/engine/api/entities';
import { clearSearchCache } from '@/engine/api/search';
import { THEMES, type Theme } from '@/engine/storage/settings-schema';
import { openEditProfile } from '@/features/profile/editProfileStore';
import { invalidateQuery, openFolderForm } from '@/features/shared';
import { THEME_LABELS } from '@/features/theme/theme';
import type { AuthUser } from '@/engine/types';
import { i18n } from '@/i18n';
import { setSettingValue } from '@/stores/settings';
import { toast } from '@/ui';
import type { Command } from './commands';
import { icon } from './icon';
import { usePalette } from './paletteStore';

const viewProfile = async (navigate: (path: string) => void) => {
    const { username } = await getMyProfile();
    navigate(username ? `/user/@${username}` : '/account');
};

const editProfile = async (userId: string) => {
    const profile = await getMyProfile();
    openEditProfile(profile, () => invalidateQuery(`profile:${userId}`));
};

const themeLabel = (theme: Theme): string => i18n.t(THEME_LABELS[theme]);

const failed = (title: string) => (error: unknown) => toast.error(title, { description: String(error) });

const accountCommands = (user: AuthUser, navigate: (path: string) => void): Command[] => [
    {
        id: 'account:profile',
        label: i18n.t('shell.palette.commands.viewProfile'),
        group: i18n.t('shell.palette.groups.account'),
        keywords: i18n.t('shell.palette.keywords.viewProfile'),
        icon: icon(User),
        run: () => void viewProfile(navigate).catch(failed(i18n.t('shell.palette.toasts.profileFailed'))),
    },
    {
        id: 'account:edit-profile',
        label: i18n.t('shell.palette.commands.editProfile'),
        group: i18n.t('shell.palette.groups.account'),
        keywords: i18n.t('shell.palette.keywords.editProfile'),
        icon: icon(Pencil),
        run: () => void editProfile(user.id).catch(failed(i18n.t('shell.palette.toasts.profileFailed'))),
    },
];

export const systemCommands = (navigate: (path: string) => void, user: AuthUser | null): Command[] => [
    {
        id: 'library:create-folder',
        label: i18n.t('shell.palette.commands.createFolder'),
        group: i18n.t('shell.palette.groups.library'),
        keywords: i18n.t('shell.palette.keywords.createFolder'),
        icon: icon(FolderPlus),
        run: () => openFolderForm(),
    },
    ...THEMES.filter((theme) => theme !== 'custom').map((theme) => ({
        id: `theme:${theme}`,
        label: i18n.t('shell.palette.commands.theme', { theme: themeLabel(theme) }),
        group: i18n.t('shell.palette.groups.theme'),
        keywords: i18n.t('shell.palette.keywords.theme', { theme }),
        icon: icon(Palette),
        run: () => {
            setSettingValue('theme', theme);
            toast(i18n.t('shell.palette.toasts.themeSet', { theme: themeLabel(theme) }));
        },
    })),
    {
        id: 'system:cache',
        label: i18n.t('shell.palette.commands.clearCache'),
        group: i18n.t('shell.palette.groups.system'),
        keywords: i18n.t('shell.palette.keywords.clearCache'),
        icon: icon(Trash2),
        run: () => {
            clearEntityCache();
            clearSearchCache();
            toast.success(i18n.t('shell.palette.toasts.cacheCleared'));
        },
    },
    {
        id: 'system:shortcuts',
        label: i18n.t('shell.palette.commands.shortcuts'),
        group: i18n.t('shell.palette.groups.system'),
        keywords: i18n.t('shell.palette.keywords.shortcuts'),
        icon: icon(Keyboard),
        run: () => usePalette.getState().setShortcutsOpen(true),
    },
    {
        id: 'system:export',
        label: i18n.t('shell.palette.commands.exportData'),
        group: i18n.t('shell.palette.groups.system'),
        keywords: i18n.t('shell.palette.keywords.exportData'),
        icon: icon(Upload),
        run: () => {
            setSettingValue('settingsActiveTab', 'system');
            navigate('/settings');
        },
    },
    {
        id: 'system:search-settings',
        label: i18n.t('shell.palette.commands.searchSettings'),
        group: i18n.t('shell.palette.groups.system'),
        keywords: i18n.t('shell.palette.keywords.searchSettings'),
        icon: icon(Search),
        keepOpen: true,
        run: () => usePalette.getState().enterSettingsMode(),
    },
    ...(user ? accountCommands(user, navigate) : []),
];
