import { describe, expect, it } from 'vitest';
import { filterGroups, normalizeQuery } from './search';
import type { SettingGroup } from './types';

const groups: SettingGroup[] = [
    {
        title: 'Playback',
        items: [
            { kind: 'toggle', setting: 'crossfade', label: 'Crossfade', description: 'Overlap tracks' },
            { kind: 'toggle', setting: 'monoAudio', label: 'Mono Audio', keywords: 'channels' },
        ],
    },
    { title: 'Other', items: [{ kind: 'toggle', setting: 'analytics', label: 'Analytics' }] },
];

describe('settings search', () => {
    it('normalizes queries', () => {
        expect(normalizeQuery('  CrossFade ')).toBe('crossfade');
    });

    it('matches labels, descriptions and keywords and drops empty groups', () => {
        expect(filterGroups(groups, 'overlap').map((g) => g.items.map((i) => i.label))).toEqual([['Crossfade']]);
        expect(filterGroups(groups, 'channels')[0]?.items[0]?.label).toBe('Mono Audio');
        expect(filterGroups(groups, 'nothing')).toEqual([]);
    });
});
