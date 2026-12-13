import { getSetting, setSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { StoredTrack } from '@/engine/storage/stored';
import { decodeTrack, encodeTrack } from '@/engine/storage/wire';
import { createEntry, REPEAT, type QueueEntry, type QueueSnapshot, type RepeatMode } from './queue-model';

const decodeList = (raw: unknown): QueueEntry[] => {
    if (!Array.isArray(raw)) return [];
    const entries: QueueEntry[] = [];
    for (const item of raw as StoredTrack[]) {
        if (!item || typeof item !== 'object' || item.id === undefined || item.id === null) continue;
        try {
            entries.push(createEntry(decodeTrack(item)));
        } catch {
            continue;
        }
    }
    return entries;
};

const shareIdentity = (entries: QueueEntry[], pool: readonly QueueEntry[]): QueueEntry[] => {
    const unused = [...pool];
    return entries.map((entry) => {
        const match = unused.findIndex((e) => e.track.id === entry.track.id);
        return match === -1 ? entry : (unused.splice(match, 1)[0] ?? entry);
    });
};

const isRepeat = (value: unknown): value is RepeatMode => value === 0 || value === 1 || value === 2;

export const loadQueue = (): QueueSnapshot | null => {
    const saved = getSetting(SETTINGS.playbackQueue);
    if (!saved || typeof saved !== 'object') return null;
    const original = decodeList(saved.originalQueueBeforeShuffle);
    const queue = shareIdentity(decodeList(saved.queue), original);
    const shuffled = shareIdentity(decodeList(saved.shuffledQueue), original);
    const shuffle = saved.shuffleActive === true;
    const active = shuffle ? shuffled : queue;
    const index = typeof saved.currentQueueIndex === 'number' ? saved.currentQueueIndex : -1;
    return {
        queue,
        shuffled,
        original,
        shuffle,
        index: index >= 0 && index < active.length ? index : -1,
        repeat: isRepeat(saved.repeatMode) ? saved.repeatMode : REPEAT.OFF,
    };
};

export const saveQueue = (state: QueueSnapshot): void => {
    const encode = (list: readonly QueueEntry[]) => list.map((e) => encodeTrack(e.track));
    setSetting(SETTINGS.playbackQueue, {
        queue: encode(state.queue),
        shuffledQueue: encode(state.shuffled),
        originalQueueBeforeShuffle: encode(state.original),
        currentQueueIndex: state.index,
        shuffleActive: state.shuffle,
        repeatMode: state.repeat,
    });
};

export const savePosition = (trackId: string, time: number, duration: number): void => {
    if (!time || (duration && duration - time < 5)) setSetting(SETTINGS.playbackPosition, null);
    else setSetting(SETTINGS.playbackPosition, { id: trackId, time: Math.floor(time * 10) / 10 });
};

export const loadPosition = (trackId: string): number => {
    const saved = getSetting(SETTINGS.playbackPosition);
    return saved && saved.id === trackId && saved.time > 0 ? saved.time : 0;
};
