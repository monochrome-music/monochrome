import { describe, expect, test } from 'vitest';
import type { Track } from '@/engine/types';
import { formatDate } from '@/i18n/format';
import { groupByDay } from './groupByDay';

const track = (id: string) => ({ id, title: id }) as unknown as Track;

describe('groupByDay', () => {
    test('groups history by calendar day with relative labels', () => {
        const now = new Date(2026, 5, 10, 15).getTime();
        const groups = groupByDay(
            [
                { track: track('a'), timestamp: new Date(2026, 5, 10, 9).getTime() },
                { track: track('b'), timestamp: new Date(2026, 5, 10, 1).getTime() },
                { track: track('c'), timestamp: new Date(2026, 5, 9, 23).getTime() },
                { track: track('d'), timestamp: new Date(2026, 5, 1, 12).getTime() },
            ],
            now
        );
        expect(groups.map((group) => group.label)).toEqual([
            'Today',
            'Yesterday',
            formatDate(new Date(2026, 5, 1), {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
            }),
        ]);
        expect(groups.map((group) => group.tracks.map((item) => item.id))).toEqual([['a', 'b'], ['c'], ['d']]);
        expect(groups[0]?.playedAt).toEqual([new Date(2026, 5, 10, 9).getTime(), new Date(2026, 5, 10, 1).getTime()]);
    });
});
