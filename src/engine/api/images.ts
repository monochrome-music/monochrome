import { offlineCoverUrl } from '@/engine/offline/covers';
import { API_ROOT } from './http';

export const COVER_PLACEHOLDER = '/images/cover-placeholder.svg';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isLegacyCover = (id: string | null | undefined): id is string => typeof id === 'string' && UUID.test(id);

const isDirect = (id: string) => /^(?:https?:|blob:|data:|assets\/|\/)/.test(id);

export const onlineImageUrl = (id: string | null | undefined, size: number | string = 320): string => {
    if (!id) return COVER_PLACEHOLDER;
    if (isDirect(id)) return id;
    if (!isLegacyCover(id)) return COVER_PLACEHOLDER;
    const px = Math.max(80, Math.min(1280, parseInt(String(size), 10) || 320));
    return `${API_ROOT}/default/proxy/l/${id.toLowerCase()}/${px}`;
};

export const imageUrl = (id: string | null | undefined, size: number | string = 320): string =>
    (id && offlineCoverUrl(id)) || onlineImageUrl(id, size);
