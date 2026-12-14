import { afterEach, describe, expect, it } from 'vitest';
import { i18n } from '@/i18n';
import { filterGroups, normalizeQuery } from './search';
import type { SettingGroup } from './types';

const groups: SettingGroup[] = [
    {
        title: 'settings.audio.groups.playback',
        items: [
            {
                kind: 'toggle',
                setting: 'crossfade',
                label: 'settings.audio.crossfade.label',
                description: 'settings.audio.crossfade.description',
            },
            {
                kind: 'toggle',
                setting: 'monoAudio',
                label: 'settings.audio.monoAudio.label',
                keywords: 'settings.audio.binaural.keywords',
            },
        ],
    },
    {
        title: { text: 'Maloja' },
        items: [{ kind: 'toggle', setting: 'maloja', label: { text: 'Maloja' } }],
    },
];

const labels = (result: SettingGroup[]) => result.map((group) => group.items.map((item) => item.label));

describe('settings search', () => {
    afterEach(async () => {
        await i18n.changeLanguage('en');
    });

    it('normalizes queries', () => {
        expect(normalizeQuery('  CrossFade ')).toBe('crossfade');
    });

    it('matches labels, descriptions and keywords and drops empty groups', () => {
        expect(labels(filterGroups(groups, 'overlap'))).toEqual([['settings.audio.crossfade.label']]);
        expect(filterGroups(groups, 'headphones')[0]?.items[0]?.label).toBe('settings.audio.monoAudio.label');
        expect(labels(filterGroups(groups, 'maloja'))).toEqual([[{ text: 'Maloja' }]]);
        expect(filterGroups(groups, 'nothing')).toEqual([]);
    });

    it('matches the current language and English', async () => {
        i18n.addResourceBundle('de', 'translation', {
            settings: { audio: { crossfade: { label: 'Überblendung' } } },
        });
        await i18n.changeLanguage('de');
        expect(labels(filterGroups(groups, 'überblend'))).toEqual([['settings.audio.crossfade.label']]);
        expect(labels(filterGroups(groups, 'crossfade'))).toEqual([['settings.audio.crossfade.label']]);
    });
});
