import type { SettingName } from '@/engine/storage/settings-schema';
import { SIDEBAR_ITEMS } from '@/engine/storage/settings-schema';

export type SidebarItemId = (typeof SIDEBAR_ITEMS)[number];
export type SidebarShowSetting = Extract<SettingName, `sidebarShow${string}`>;

export const SIDEBAR_VISIBILITY: Record<SidebarItemId, SidebarShowSetting | null> = {
    'sidebar-nav-home': 'sidebarShowHome',
    'sidebar-nav-library': 'sidebarShowLibrary',
    'sidebar-nav-recent': 'sidebarShowRecent',
    'sidebar-nav-unreleased': 'sidebarShowUnreleased',
    'sidebar-nav-donate': 'sidebarShowDonate',
    'sidebar-nav-settings': null,
    'sidebar-nav-about-bottom': 'sidebarShowAbout',
    'sidebar-nav-discordbtn': 'sidebarShowDiscord',
    'sidebar-nav-party': 'sidebarShowParty',
    'sidebar-nav-githubbtn': 'sidebarShowGithub',
};

export const arrangeByOrder = <T extends { id?: SidebarItemId }>(
    items: readonly T[],
    order: readonly string[]
): T[] => {
    const rank = (item: T) => (item.id ? order.indexOf(item.id) : -1);
    const ordered = items.filter((item) => item.id).sort((a, b) => rank(a) - rank(b));
    let slot = 0;
    return items.map((item) => (item.id ? (ordered[slot++] ?? item) : item));
};
