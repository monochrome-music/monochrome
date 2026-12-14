import Fuse from 'fuse.js';
import { Settings } from 'lucide-react';
import { i18n } from '@/i18n';
import { labelId, translateLabel } from '@/features/settings/label';
import { TABS } from '@/features/settings/sections';
import { setSettingValue } from '@/stores/settings';
import { icon } from './icon';
import type { PaletteItem } from './usePaletteResults';

interface SettingEntry {
    id: string;
    label: string;
    description?: string;
    english: string;
    tabId: string;
    tabLabel: string;
}

const buildEntries = (): SettingEntry[] =>
    TABS.flatMap((tab) =>
        tab.groups.flatMap((group) =>
            group.items.map((item) => ({
                id: `${tab.id}:${labelId(group.title)}:${labelId(item.label)}`,
                label: translateLabel(item.label),
                description: item.description && i18n.t(item.description),
                english: [item.label, item.description]
                    .map((label) => (label === undefined ? '' : translateLabel(label, 'en')))
                    .join(' '),
                tabId: tab.id,
                tabLabel: i18n.t(tab.label),
            }))
        )
    );

export const settingsResults = (query: string, navigate: (path: string) => void): PaletteItem[] => {
    const entries = buildEntries();
    const fuse = new Fuse(entries, { keys: ['label', 'description', 'english'], threshold: 0.4, ignoreLocation: true });
    return (query ? fuse.search(query).map((result) => result.item) : entries).map((entry) => ({
        id: `setting:${entry.id}`,
        label: entry.label,
        detail: entry.description,
        group: i18n.t('shell.palette.settingsGroup', { tab: entry.tabLabel }),
        icon: icon(Settings),
        run: () => {
            setSettingValue('settingsActiveTab', entry.tabId);
            navigate('/settings');
        },
    }));
};
