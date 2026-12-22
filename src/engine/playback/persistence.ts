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

const legacyOrder = (queue: QueueEntry[], shuffled: StoredTrack[]): number[] => {
    // Consume duplicate IDs in their original order, without repeatedly searching and splicing.
    const indices = new Map<string, number[]>();
    for (let i = queue.length - 1; i >= 0; i--) {
        const id = queue[i]!.track.id;
        const slots = indices.get(id);
        if (slots) slots.push(i);
        else indices.set(id, [i]);
    }
    return shuffled.map((item) => indices.get(String(item?.id))?.pop() ?? -1);
};

const validOrder = (order: unknown, count: number): order is number[] =>
    Array.isArray(order) &&
    order.length === count &&
    order.every((i) => Number.isInteger(i) && i >= 0 && i < count) &&
    new Set(order).size === count;

const isRepeat = (value: unknown): value is RepeatMode => value === 0 || value === 1 || value === 2;

export const loadQueue = (): QueueSnapshot | null => {
    const saved = getSetting(SETTINGS.playbackQueue);
    if (!saved || typeof saved !== 'object') return null;
    const legacy = saved.shuffleActive === true && Array.isArray(saved.shuffledQueue);
    const queue = decodeList(
        legacy && saved.originalQueueBeforeShuffle?.length ? saved.originalQueueBeforeShuffle : saved.queue
    );
    const order = legacy ? legacyOrder(queue, saved.shuffledQueue!) : saved.shuffleOrder;
    const shuffle = saved.shuffleActive === true && validOrder(order, queue.length);
    const index = saved.currentQueueIndex ?? -1;
    return {
        queue,
        shuffled: shuffle ? order.map((i) => queue[i]!) : [],
        shuffle,
        index: Number.isInteger(index) && index >= 0 && index < queue.length ? index : -1,
        repeat: isRepeat(saved.repeatMode) ? saved.repeatMode : REPEAT.OFF,
    };
};

export const saveQueue = (state: QueueSnapshot): void => {
    let shuffleOrder: number[] | undefined;
    if (state.shuffle) {
        const indices = new Map(state.queue.map((entry, i) => [entry, i]));
        shuffleOrder = state.shuffled.map((entry) => indices.get(entry)!);
    }
    try {
        setSetting(SETTINGS.playbackQueue, {
            queue: state.queue.map((entry) => encodeTrack(entry.track)),
            shuffleOrder,
            currentQueueIndex: state.index,
            shuffleActive: state.shuffle,
            repeatMode: state.repeat,
        });
    } catch (error) {
        // A queue too large for localStorage must still be playable.
        if (!(error instanceof DOMException && error.name === 'QuotaExceededError')) throw error;
    }
};

export const savePosition = (trackId: string, time: number, duration: number): void => {
    if (!time || (duration && duration - time < 5)) setSetting(SETTINGS.playbackPosition, null);
    else setSetting(SETTINGS.playbackPosition, { id: trackId, time: Math.floor(time * 10) / 10 });
};

export const loadPosition = (trackId: string): number => {
    const saved = getSetting(SETTINGS.playbackPosition);
    return saved && saved.id === trackId && saved.time > 0 ? saved.time : 0;
};
