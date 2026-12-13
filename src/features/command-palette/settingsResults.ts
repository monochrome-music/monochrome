import Fuse from 'fuse.js';
import { Settings } from 'lucide-react';
import { TABS } from '@/features/settings/sections';
import { setSettingValue } from '@/stores/settings';
import { icon } from './icon';
import type { PaletteItem } from './usePaletteResults';

interface SettingEntry {
    id: string;
    label: string;
    description?: string;
    tabId: string;
    tabLabel: string;
}

const ENTRIES: SettingEntry[] = TABS.flatMap((tab) =>
    tab.groups.flatMap((group) =>
        group.items.map((item) => ({
            id: `${tab.id}:${group.title}:${item.label}`,
            label: item.label,
            description: item.description,
            tabId: tab.id,
            tabLabel: tab.label,
        }))
    )
);

const fuse = new Fuse(ENTRIES, { keys: ['label', 'description'], threshold: 0.4, ignoreLocation: true });

export const settingsResults = (query: string, navigate: (path: string) => void): PaletteItem[] =>
    (query ? fuse.search(query).map((result) => result.item) : ENTRIES).map((entry) => ({
        id: `setting:${entry.id}`,
        label: entry.label,
        detail: entry.description,
        group: `Settings • ${entry.tabLabel}`,
        icon: icon(Settings),
        run: () => {
            setSettingValue('settingsActiveTab', entry.tabId);
            navigate('/settings');
        },
    }));
