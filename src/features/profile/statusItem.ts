import type { Album, Track } from '@/engine/types';
import { albumPath, coverSrc, trackPath } from '@/features/shared';

interface StatusItem {
    type: 'track' | 'album';
    id: string;
    text: string;
    title: string;
    subtitle: string;
    image: string;
    link: string;
}

const parseJson = (text: string): unknown => {
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
};

export const parseStatus = (raw: string): StatusItem | string | null => {
    const text = raw.trim();
    if (!text) return null;
    const parsed = parseJson(text) as Partial<StatusItem> | null;
    return parsed && typeof parsed === 'object' && parsed.title && parsed.link ? (parsed as StatusItem) : text;
};

export const statusFor = (item: Track | Album): StatusItem => {
    const subtitle = item.artist.name;
    const cover = item.kind === 'track' ? item.album?.cover : item.cover;
    return {
        type: item.kind,
        id: item.id,
        text: `${item.title} - ${subtitle}`,
        title: item.title,
        subtitle,
        image: coverSrc(cover, 160) ?? '',
        link: item.kind === 'track' ? trackPath(item.id) : albumPath(item.id),
    };
};
