import type { Player } from '../playback/player';
import { decodeTrack, encodeTrack } from '../storage/wire';
import type { ConnectAction, ConnectPlayback, PlaybackEvent } from './types';

const QUEUE_WINDOW = 100;

const run = (player: Player, action: ConnectAction, value = 0): Promise<void> | void => {
    switch (action) {
        case 'play':
            return player.resume();
        case 'pause':
            return player.pause();
        case 'toggle':
            return player.togglePlay();
        case 'next':
            return player.next();
        case 'previous':
            return player.prev();
        case 'seek':
            return player.seek(value);
        case 'volume':
            return player.setVolume(value);
    }
};

export const createConnectPlayback = (player: Player): ConnectPlayback => {
    const { core } = player;
    const isPlaying = () => !!core.track && !core.active.paused;
    return {
        isPlaying,
        snapshot: () => {
            const entries = core.queue.active;
            const index = Math.max(0, core.queue.index);
            const start = Math.max(0, index - Math.floor(QUEUE_WINDOW / 2));
            const element = core.active;
            return {
                track: core.track ? encodeTrack(core.track) : null,
                queue: entries.slice(start, start + QUEUE_WINDOW).map((entry) => encodeTrack(entry.track)),
                index: index - start,
                position: element.currentTime || 0,
                duration: Number.isFinite(element.duration) ? element.duration : 0,
                playing: isPlaying(),
                volume: core.userVolume,
                shuffle: core.queue.shuffle,
                repeat: core.queue.repeat,
            };
        },
        subscribe: (listener: (event: PlaybackEvent) => void) => {
            const update = () => listener('update');
            let volume = core.userVolume;
            const onChange = () => {
                if (core.userVolume === volume) return;
                volume = core.userVolume;
                update();
            };
            const onMetadata = (event: Event) => {
                if (event.target === core.active) update();
            };
            for (const element of core.elements) element.addEventListener('loadedmetadata', onMetadata);
            const offs = [
                core.events.on('play', () => listener('play')),
                core.events.on('pause', update),
                core.events.on('seeked', update),
                core.events.on('change', onChange),
            ];
            return () => {
                for (const element of core.elements) element.removeEventListener('loadedmetadata', onMetadata);
                offs.forEach((off) => off());
            };
        },
        load: async (queue, index, position, play) => {
            core.queue.set(queue.map(decodeTrack), index);
            await core.playFromQueue(position);
            if (!play) player.pause();
        },
        run: async (action, value) => run(player, action, value),
    };
};
