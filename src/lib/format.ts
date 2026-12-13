export const formatTime = (seconds: number): string => {
    if (!Number.isFinite(seconds)) return '0:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};

export const formatDuration = (seconds: number): string => {
    if (!seconds || !Number.isFinite(seconds)) return '0 min';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return hours > 0 ? `${hours} hr ${minutes} min` : `${minutes} min`;
};

export const totalDuration = (items: readonly { duration?: number | null }[]): number =>
    items.reduce((total, item) => total + (item.duration || 0), 0);

export const yearOf = (date: string | null | undefined): number | null => {
    if (!date) return null;
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime()) ? null : parsed.getFullYear();
};

export const formatBytes = (bytes: number): string => {
    if (bytes < 1024 ** 2) return `${Math.max(0, Math.round(bytes / 1024))} KB`;
    if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
    return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
};
