import type { Track } from '@/engine/types';
import { shuffled } from '@/lib/random';
import type { PlayerCore } from './core';
import type { QueueExtension } from './extension';
import { wipeQueue } from './queue-actions';

const RADIO_START = 5;

export const startRadio = async (
    core: PlayerCore,
    ext: QueueExtension,
    seeds: readonly Track[],
    play: (tracks: readonly Track[]) => Promise<void>
): Promise<void> => {
    ext.enableRadioFlag();
    wipeQueue(core);
    let initial: Track[];
    if (seeds.length) {
        ext.setRadioSeeds([...seeds]);
        initial = seeds.slice(0, RADIO_START);
    } else {
        const picked = await ext.pickSeeds();
        initial = shuffled(picked).slice(0, RADIO_START);
    }
    if (initial.length) await play(initial);
    const queue = core.queue;
    if (queue.index >= queue.active.length - 2) await ext.fetchRadio();
};
