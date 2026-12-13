import type { StoredTrack } from '../storage/stored';
import type { ConnectAction, ConnectState } from './types';

const LOCAL_URL_KEYS = ['audioUrl', 'streamUrl', 'remoteUrl'];

const stripLocalUrls = (track: StoredTrack): StoredTrack =>
    Object.fromEntries(Object.entries(track).filter(([key]) => !LOCAL_URL_KEYS.includes(key))) as StoredTrack;

const finite = (value: unknown): number | null => {
    const number = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
    return Number.isFinite(number) ? number : null;
};

export const takeoverQueue = (
    state: Partial<ConnectState>,
    track: StoredTrack
): { queue: StoredTrack[]; index: number } => {
    const queue = (state.queue?.length ? state.queue : [track]).map(stripLocalUrls);
    let index = Math.min(Math.max(0, state.index || 0), queue.length - 1);
    if (String(queue[index]?.id) !== String(track.id)) {
        const found = queue.findIndex((item) => String(item.id) === String(track.id));
        if (found < 0) queue.unshift(stripLocalUrls(track));
        index = Math.max(0, found);
    }
    return { queue, index };
};

type CommandArgument = { skip: true } | { skip: false; value?: number };

export const commandArgument = (action: ConnectAction, value: unknown): CommandArgument => {
    if (action !== 'seek' && action !== 'volume') return { skip: false };
    const number = finite(value);
    if (number === null) return { skip: true };
    return { skip: false, value: action === 'volume' ? Math.min(1, Math.max(0, number)) : number };
};

export const optimisticPlaying = (action: ConnectAction, playing: boolean): boolean | null => {
    if (action === 'toggle') return !playing;
    if (action === 'play' || action === 'pause') return action === 'play';
    return null;
};
