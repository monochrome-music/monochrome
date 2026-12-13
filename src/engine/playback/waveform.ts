import { listenDescriptor, resolveListenId } from '@/engine/api/listen';
import { ensurePlaybackSession } from '@/engine/api/session';
import type { Track } from '@/engine/types';

const PEAKS_PER_SECOND = 4;
const MAX_PEAKS = 1000;
const STRIDE = 8;
const SAMPLE_RATE = 8000;
const CACHE_LIMIT = 24;

const cache = new Map<string, Promise<Float32Array | null>>();

export const extractPeaks = (channel: Float32Array, duration: number): Float32Array => {
    const count = Math.max(1, Math.min(Math.floor(PEAKS_PER_SECOND * duration), MAX_PEAKS));
    const step = Math.max(1, Math.floor(channel.length / count));
    const peaks = new Float32Array(count);
    let loudest = 0;
    for (let i = 0; i < count; i++) {
        let max = 0;
        const end = Math.min(channel.length, (i + 1) * step);
        for (let j = i * step; j < end; j += STRIDE) max = Math.max(max, Math.abs(channel[j] ?? 0));
        peaks[i] = max;
        loudest = Math.max(loudest, max);
    }
    if (loudest > 0) for (let i = 0; i < count; i++) peaks[i] = (peaks[i] ?? 0) / loudest;
    return peaks;
};

const sourceUrl = async (track: Track): Promise<string | null> => {
    if (track.source.type !== 'catalog') return null;
    const id = await resolveListenId(track);
    await ensurePlaybackSession();
    return listenDescriptor(id, 'LOW').url;
};

const decode = async (url: string): Promise<Float32Array> => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = await new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(await response.arrayBuffer());
    return extractPeaks(buffer.getChannelData(0), buffer.duration);
};

const generate = async (track: Track): Promise<Float32Array | null> => {
    const url = await sourceUrl(track);
    return url ? decode(url) : null;
};

export const loadWaveform = (track: Track): Promise<Float32Array | null> => {
    const hit = cache.get(track.id);
    if (hit) return hit;
    const pending = generate(track).catch(() => null);
    cache.set(track.id, pending);
    void pending.then((peaks) => {
        if (!peaks) cache.delete(track.id);
    });
    for (const id of cache.keys()) {
        if (cache.size <= CACHE_LIMIT) break;
        cache.delete(id);
    }
    return pending;
};
