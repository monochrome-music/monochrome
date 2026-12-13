import { FolderPlus, Keyboard, Palette, Pencil, Search, Trash2, Upload, User } from 'lucide-react';
import { getMyProfile } from '@/engine/accounts/profile';
import { clearEntityCache } from '@/engine/api/entities';
import { clearSearchCache } from '@/engine/api/search';
import { THEMES } from '@/engine/storage/settings-schema';
import { openEditProfile } from '@/features/profile/editProfileStore';
import { invalidateQuery, openFolderForm } from '@/features/shared';
import { THEME_LABELS } from '@/features/theme/theme';
import type { AuthUser } from '@/engine/types';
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

const failed = (title: string) => (error: unknown) => toast.error(title, { description: String(error) });

const accountCommands = (user: AuthUser, navigate: (path: string) => void): Command[] => [
    {
        id: 'account:profile',
        label: 'View profile',
        group: 'Account',
        keywords: 'profile account user me',
        icon: icon(User),
        run: () => void viewProfile(navigate).catch(failed('Could not load profile')),
    },
    {
        id: 'account:edit-profile',
        label: 'Edit profile',
        group: 'Account',
        keywords: 'edit profile username avatar display name',
        icon: icon(Pencil),
        run: () => void editProfile(user.id).catch(failed('Could not load profile')),
    },
];

export const systemCommands = (navigate: (path: string) => void, user: AuthUser | null): Command[] => [
    {
        id: 'library:create-folder',
        label: 'Create folder',
        group: 'Library',
        keywords: 'create new folder add organize',
        icon: icon(FolderPlus),
        run: () => openFolderForm(),
    },
    ...THEMES.filter((theme) => theme !== 'custom').map((theme) => ({
        id: `theme:${theme}`,
        label: `Theme: ${THEME_LABELS[theme]}`,
        group: 'Theme',
        keywords: `theme appearance ${theme}`,
        icon: icon(Palette),
        run: () => {
            setSettingValue('theme', theme);
            toast(`Theme set to ${THEME_LABELS[theme]}`);
        },
    })),
    {
        id: 'system:cache',
        label: 'Clear cache',
        group: 'System',
        keywords: 'cache clear reset clean',
        icon: icon(Trash2),
        run: () => {
            clearEntityCache();
            clearSearchCache();
            toast.success('Cache cleared');
        },
    },
    {
        id: 'system:shortcuts',
        label: 'View keyboard shortcuts',
        group: 'System',
        keywords: 'keyboard shortcuts keys hotkeys bindings',
        icon: icon(Keyboard),
        run: () => usePalette.getState().setShortcutsOpen(true),
    },
    {
        id: 'system:export',
        label: 'Export data',
        group: 'System',
        keywords: 'export backup data save',
        icon: icon(Upload),
        run: () => {
            setSettingValue('settingsActiveTab', 'system');
            navigate('/settings');
        },
    },
    {
        id: 'system:search-settings',
        label: 'Search settings...',
        group: 'System',
        keywords: 'setting find search preference option configure',
        icon: icon(Search),
        keepOpen: true,
        run: () => usePalette.getState().enterSettingsMode(),
    },
    ...(user ? accountCommands(user, navigate) : []),
];
