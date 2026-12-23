import { i18n } from '@/i18n';
import { formatNumber } from '@/i18n/format';

export const formatTime = (seconds: number): string => {
    if (!Number.isFinite(seconds)) return '0:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};

export const formatDuration = (seconds: number): string => {
    if (!seconds || !Number.isFinite(seconds)) return i18n.t('engine.format.minutes', { minutes: 0 });
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return hours > 0
        ? i18n.t('engine.format.hoursMinutes', { hours, minutes })
        : i18n.t('engine.format.minutes', { minutes });
};

export const totalDuration = (items: readonly { duration?: number | null }[]): number =>
    items.reduce((total, item) => total + (item.duration || 0), 0);

export const yearOf = (date: string | null | undefined): number | null => {
    if (!date) return null;
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime()) ? null : parsed.getUTCFullYear();
};

const fixed = (value: number, digits: number) =>
    formatNumber(value, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false });

export const formatBytes = (bytes: number): string => {
    if (bytes < 1024 ** 2)
        return i18n.t('engine.format.kilobytes', { value: formatNumber(Math.max(0, Math.round(bytes / 1024))) });
    if (bytes < 1024 ** 3) return i18n.t('engine.format.megabytes', { value: fixed(bytes / 1024 ** 2, 1) });
    return i18n.t('engine.format.gigabytes', { value: fixed(bytes / 1024 ** 3, 2) });
};
