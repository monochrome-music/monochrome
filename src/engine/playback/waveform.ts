import { LruCache, RequestDeduper } from '@/engine/api/cache';
import { requestPlay, resolveListenId } from '@/engine/api/listen';
import { activeSource, sourceScopedId, type SourceKey } from '@/engine/api/source-choice';
import type { Track } from '@/engine/types';

const PEAKS_PER_SECOND = 4;
const MAX_PEAKS = 1000;
const STRIDE = 8;
const SAMPLE_RATE = 8000;
const CACHE_LIMIT = 24;

const cache = new LruCache<string, Float32Array>(CACHE_LIMIT);
const pending = new RequestDeduper();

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

export const waveformKey = (track: Track, source = activeSource(track.id)): string => sourceScopedId(track.id, source);

const generate = async (track: Track, only: SourceKey | null, signal: AbortSignal): Promise<Float32Array> => {
    const id = await resolveListenId(track, { signal });
    signal.throwIfAborted();
    const chosen = only ? await requestPlay(id, 'LOW', { only, signal }).catch(() => null) : null;
    signal.throwIfAborted();
    const { url } = chosen ?? (await requestPlay(id, 'LOW', { signal }));
    signal.throwIfAborted();
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bytes = await response.arrayBuffer();
    signal.throwIfAborted();
    const buffer = await new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(bytes);
    // Web Audio cannot cancel a decode already in progress.
    signal.throwIfAborted();
    const peaks = extractPeaks(buffer.getChannelData(0), buffer.duration);
    cache.set(waveformKey(track, only), peaks);
    return peaks;
};

export const loadWaveform = async (track: Track, signal?: AbortSignal): Promise<Float32Array | null> => {
    if (signal?.aborted || track.source.type !== 'catalog') return null;
    const only = activeSource(track.id);
    const key = waveformKey(track, only);
    const hit = cache.get(key);
    if (hit) return hit;
    return pending.run(key, (shared) => generate(track, only, shared), signal).catch(() => null);
};
