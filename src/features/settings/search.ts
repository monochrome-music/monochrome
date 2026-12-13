import type { SettingGroup, SettingItem } from './types';

export const normalizeQuery = (query: string): string => query.trim().toLowerCase();

const itemMatches = (item: SettingItem, query: string): boolean =>
    [item.label, item.description, item.keywords].some((text) => text?.toLowerCase().includes(query));

export const filterGroups = (groups: readonly SettingGroup[], query: string): SettingGroup[] =>
    groups
        .map((group) => ({ ...group, items: group.items.filter((item) => itemMatches(item, query)) }))
        .filter((group) => group.items.length > 0);
