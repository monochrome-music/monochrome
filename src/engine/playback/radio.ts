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
    play: (tracks: readonly Track[]) => Promise<void>,
    resume: () => Promise<void>
): Promise<void> => {
    ext.enableRadioFlag();
    ext.setArtistContext(null);
    const entry = core.queue.current;
    if (entry && core.track && core.track.id === seeds[0]?.id && entry.track.id === core.track.id) {
        ext.setRadioSeeds([...seeds]);
        core.queue.clear(entry);
        core.queue.add(seeds.slice(1, RADIO_START), true);
        core.persistQueue();
        core.notify();
        await Promise.all([resume(), ext.fetchRadio()]);
        return;
    }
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
