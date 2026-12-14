import type { HistoryEntry, Track } from '@/engine/types';
import { i18n } from '@/i18n';
import { formatDate } from '@/i18n/format';

export interface DayGroup {
    key: string;
    label: string;
    tracks: Track[];
    playedAt: number[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

const dayLabel = (day: Date, today: Date): string => {
    const diff = Math.round((today.getTime() - day.getTime()) / DAY_MS);
    if (diff === 0) return i18n.t('library.recent.today');
    if (diff === 1) return i18n.t('library.recent.yesterday');
    return formatDate(day, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
};

const startOfDay = (timestamp: number): Date => {
    const date = new Date(timestamp);
    date.setHours(0, 0, 0, 0);
    return date;
};

export const groupByDay = (entries: readonly HistoryEntry[], now = Date.now()): DayGroup[] => {
    const today = startOfDay(now);
    const groups = new Map<string, DayGroup>();
    for (const entry of entries) {
        const day = startOfDay(entry.timestamp);
        const key = day.toISOString();
        const group = groups.get(key) ?? { key, label: dayLabel(day, today), tracks: [], playedAt: [] };
        group.tracks.push(entry.track);
        group.playedAt.push(entry.timestamp);
        groups.set(key, group);
    }
    return [...groups.values()];
};
