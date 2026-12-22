import type { Track } from '@/engine/types';
import type { PlayerCore } from './core';
import { resetElement } from './stream';

const stopPlayback = (core: PlayerCore): void => {
    core.sequence++;
    core.setLoading(false);
    resetElement(core.active);
    core.silence.load(null);
    core.track = null;
    core.stream = null;
    core.notify();
};

export const wipeQueue = (core: PlayerCore): void => {
    stopPlayback(core);
    core.queue.wipe();
    core.persistQueue();
};

export const addToQueue = async (core: PlayerCore, tracks: readonly Track[]): Promise<void> => {
    if (core.queue.add(tracks, !!core.track)) await core.playFromQueue(0);
    core.persistQueue();
};

export const addNext = (core: PlayerCore, tracks: readonly Track[]): void => {
    core.queue.addNext(tracks);
    core.persistQueue();
    core.preloader.request();
};

export const removeFromQueue = async (core: PlayerCore, index: number): Promise<void> => {
    const outcome = core.queue.remove(index);
    if (outcome === 'play') await core.playFromQueue(0);
    if (outcome === 'stop') stopPlayback(core);
    core.persistQueue();
    core.preloader.request();
};

export const moveInQueue = (core: PlayerCore, from: number, to: number): void => {
    core.queue.move(from, to);
    core.persistQueue();
};

export const clearQueue = (core: PlayerCore): void => {
    core.queue.clear(core.track ? core.queue.current : null);
    core.persistQueue();
};
