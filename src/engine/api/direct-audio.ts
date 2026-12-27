import { API_ROOT } from './http';
import { ensurePlaybackSession, withPlaybackSession } from './session';

const MEDIA_URL = `${API_ROOT}/v2/media?u=`;

export const shieldedAudioUrl = (raw: string): string => {
    let url: URL;
    try {
        url = new URL(raw, API_ROOT);
    } catch {
        return raw;
    }
    if (!/^https?:$/.test(url.protocol) || url.origin === API_ROOT) return url.href;
    return `${MEDIA_URL}${encodeURIComponent(url.href)}`;
};

export const openAudioUrl = async (raw: string): Promise<string> => {
    const url = shieldedAudioUrl(raw);
    if (!url.startsWith(`${API_ROOT}/`)) return url;
    await ensurePlaybackSession();
    return withPlaybackSession(url);
};
