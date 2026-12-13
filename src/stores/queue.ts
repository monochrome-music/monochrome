import { create } from 'zustand';
import { getPlayer } from '@/engine/playback/player';
import type { QueueEntry } from '@/engine/playback/queue-model';
import type { Track } from '@/engine/types';

interface QueueState {
    items: readonly QueueEntry[];
    index: number;
    playAt: (index: number) => Promise<void>;
    addNext: (tracks: Track | readonly Track[]) => void;
    addToQueue: (tracks: Track | readonly Track[]) => Promise<void>;
    removeFromQueue: (index: number) => Promise<void>;
    moveInQueue: (from: number, to: number) => void;
    clearQueue: () => void;
}

const list = (tracks: Track | readonly Track[]): readonly Track[] => ('kind' in tracks ? [tracks] : tracks);

export const useQueue = create<QueueState>()(() => ({
    items: [],
    index: -1,
    playAt: (index) => getPlayer().playAt(index),
    addNext: (tracks) => getPlayer().addNext(list(tracks)),
    addToQueue: (tracks) => getPlayer().addToQueue(list(tracks)),
    removeFromQueue: (index) => getPlayer().removeFromQueue(index),
    moveInQueue: (from, to) => getPlayer().moveInQueue(from, to),
    clearQueue: () => getPlayer().clearQueue(),
}));

export const connectQueueStore = (): (() => void) => {
    const core = getPlayer().core;
    const sync = () => {
        const items = core.queue.active;
        const state = useQueue.getState();
        if (
            state.index === core.queue.index &&
            state.items.length === items.length &&
            state.items.every((e, i) => e === items[i])
        )
            return;
        useQueue.setState({ items: [...items], index: core.queue.index });
    };
    sync();
    return core.events.on('change', sync);
};
