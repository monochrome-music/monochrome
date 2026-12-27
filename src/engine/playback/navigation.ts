import type { Track } from '@/engine/types';
import type { PlayerCore } from './core';
import type { QueueExtension } from './extension';
import { REPEAT } from './queue-model';

const RESTART_THRESHOLD_S = 3;

export interface Navigation {
    core: PlayerCore;
    extension: QueueExtension;
    addToQueue: (tracks: readonly Track[]) => Promise<void>;
}

const extendQueue = async (nav: Navigation, gesture: boolean, atEnd: boolean): Promise<boolean> => {
    const ext = nav.extension;
    const fetch =
        atEnd && ext.radioEnabled
            ? ext.fetchRadio()
            : atEnd && ext.autoplayEnabled && ext.continueEnabled
              ? ext.fetchAutoplay()
              : null;
    if (fetch) {
        void fetch.then(() => {
            if (!nav.core.queue.isLast) return playNext(nav, 0, gesture);
        });
        return true;
    }
    if (!ext.canExtendArtist) return false;
    const tracks = await ext.fetchArtistTracks();
    if (!tracks.length) return false;
    await nav.addToQueue(tracks);
    await playNext(nav, 0, gesture);
    return true;
};

export const playNext = async (nav: Navigation, depth = 0, gesture = false): Promise<void> => {
    const core = nav.core;
    const queue = core.queue;
    const options = { gesture };
    const exhausted = depth > queue.active.length;
    if (!exhausted && queue.repeat === REPEAT.ONE && core.isPlayable(queue.current?.track)) {
        return core.replayable ? core.replay() : core.playFromQueue(0, options);
    }
    if (!exhausted && !queue.isLast) {
        queue.index++;
    } else {
        if (await extendQueue(nav, gesture, queue.isLast)) return;
        if (exhausted) return core.active.pause();
        if (queue.repeat !== REPEAT.ALL) return;
        queue.index = 0;
    }
    if (!core.isPlayable(queue.current?.track)) return playNext(nav, depth + 1, gesture);
    await core.playFromQueue(0, options);
};

export const playPrevious = (core: PlayerCore, depth = 0): void => {
    const element = core.active;
    if (element.currentTime > RESTART_THRESHOLD_S) {
        element.currentTime = 0;
        core.updatePosition();
        return;
    }
    const queue = core.queue;
    if (queue.index <= 0) return;
    queue.index--;
    if (depth > queue.active.length) {
        element.pause();
        return;
    }
    if (!core.isPlayable(queue.current?.track)) return playPrevious(core, depth + 1);
    void core.playFromQueue(0);
};
