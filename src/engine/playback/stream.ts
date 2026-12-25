import { prepareListen } from '@/engine/api/listen';
import { NoSourceError } from '@/engine/api/errors';
import { isPodcastStream } from '@/engine/api/podcasts';
import { activeSource, type StreamSource } from '@/engine/api/source-choice';
import { ensurePlaybackSession, withPlaybackSession } from '@/engine/api/session';
import { createMediaUrl, hasMediaServer, releaseMediaUrl } from '@/engine/audio/media-url';
import { offlineStream } from '@/engine/offline/library';
import { UrlPool } from '@/engine/offline/url-pool';
import type { ListenDescriptor, Quality, StreamProbe, Track } from '@/engine/types';

export interface StreamInfo {
    url: string;
    sourceUrl: string;
    listenId: string | null;
    source: StreamSource | null;
    rid: string | null;
    attempt: number;
    quality: Quality | null;
    crossfadable: boolean;
    probe: StreamProbe | null;
    preloader: HTMLAudioElement | null;
}

const directInfo = (url: string): StreamInfo => ({
    url,
    sourceUrl: url,
    listenId: null,
    source: null,
    rid: null,
    attempt: 0,
    quality: null,
    crossfadable: false,
    probe: null,
    preloader: null,
});

const handedOver = new UrlPool(4, releaseMediaUrl);

const localUrl = async (url: string): Promise<string> => {
    if (!url.startsWith('blob:') || !(await hasMediaServer())) return url;
    try {
        return await handedOver.open(url, async () => createMediaUrl(await (await fetch(url)).blob()));
    } catch {
        return url;
    }
};

const fetchBlobUrl = async (url: string): Promise<string> => {
    if (!/^https?:/.test(url)) return url;
    const open = async () => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`audio fetch failed (${response.status})`);
        return createMediaUrl(await response.blob());
    };
    try {
        return (await hasMediaServer()) ? await handedOver.open(url, open) : await open();
    } catch {
        return url;
    }
};

export const resolveStream = async (
    track: Track,
    quality: Quality,
    { attempt = 0, failed = null, signal }: { attempt?: number; failed?: string | null; signal?: AbortSignal } = {}
): Promise<StreamInfo> => {
    const source = track.source;
    if (source.type === 'podcast' && isPodcastStream(source.audioUrl)) {
        await ensurePlaybackSession();
        return directInfo(withPlaybackSession(source.audioUrl));
    }
    if (source.type === 'podcast') return directInfo(source.audioUrl);
    if (source.type === 'local') return directInfo(await localUrl(source.audioUrl));
    const offline = await offlineStream(track.id);
    const chosen = activeSource(track.id);
    const saved = offline && { ...directInfo(offline.url), quality: offline.quality, probe: offline.probe };
    if (saved && (!chosen || offline.source === chosen || !navigator.onLine)) return saved;
    if (source.type === 'tracker') {
        if (!source.audioUrl) throw new NoSourceError();
        return directInfo(await fetchBlobUrl(source.audioUrl));
    }
    let descriptor: ListenDescriptor;
    try {
        descriptor = await prepareListen(track, quality, { attempt, failed, ...(signal ? { signal } : {}) });
    } catch (error) {
        if (saved && !signal?.aborted) return saved;
        throw error;
    }
    return {
        url: descriptor.url,
        sourceUrl: descriptor.sourceUrl,
        listenId: descriptor.listenId,
        source: descriptor.only ?? 'auto',
        rid: descriptor.rid,
        attempt: descriptor.attempt,
        quality: descriptor.quality,
        crossfadable: true,
        probe: null,
        preloader: null,
    };
};

export const refreshSession = (info: StreamInfo): StreamInfo =>
    info.listenId ? { ...info, url: withPlaybackSession(info.url) } : info;

export const isPreloadable = (track: Track): boolean => track.source.type === 'catalog';

export const resetElement = (element: HTMLMediaElement): void => {
    element.pause();
    element.removeAttribute('src');
    element.load();
};

export const loadElement = (element: HTMLMediaElement, url: string): void => {
    resetElement(element);
    element.preload = 'auto';
    element.src = url;
    element.load();
};

export const waitForCanPlay = (element: HTMLMediaElement, timeoutMs = 10_000): Promise<boolean> => {
    if (element.readyState >= 2) return Promise.resolve(true);
    return new Promise((resolve, reject) => {
        const cleanup = () => {
            clearTimeout(timer);
            element.removeEventListener('canplay', onCanPlay);
            element.removeEventListener('error', onError);
        };
        const onCanPlay = () => {
            cleanup();
            resolve(true);
        };
        const onError = () => {
            cleanup();
            reject(new Error('Media failed to load'));
        };
        const timer = setTimeout(() => {
            cleanup();
            if (document.visibilityState === 'hidden') resolve(false);
            else reject(new Error('Timeout waiting for audio to load'));
        }, timeoutMs);
        element.addEventListener('canplay', onCanPlay);
        element.addEventListener('error', onError);
    });
};
