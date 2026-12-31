import type { Track } from '../types';
import { json } from '../storage/codecs';
import { defineSetting, getSetting, resetSetting, setSetting } from '../storage/settings';
import { ScrobbleApiError } from './audioscrobbler';
import type { Scrobbler, ScrobbleServiceId } from './types';

const MOST = 200;
const MAX_AGE_SEC = 13 * 24 * 60 * 60;
const TRY_AGAIN_CODES = new Set([8, 11, 16, 29, 408, 429]);

export interface Unsent {
    service: ScrobbleServiceId;
    track: Track;
    timestamp: number;
}

const UNSENT = defineSetting<Unsent[]>({
    key: 'unsent-scrobbles',
    codec: json<Unsent[]>(),
    fallback: () => [],
    normalize: (value) =>
        Array.isArray(value)
            ? value.filter((x) => !!x?.service && !!x.track?.artist && Number.isFinite(x.timestamp))
            : [],
});

/** A dropped connection or a busy server is worth another go; a refusal such as a bad login isn't. */
export const worthRetrying = (error: unknown): boolean =>
    !(error instanceof ScrobbleApiError) ||
    (error.code !== null && (TRY_AGAIN_CODES.has(error.code) || error.code >= 500));

const save = (list: Unsent[]) => {
    try {
        if (list.length) setSetting(UNSENT, list.slice(-MOST));
        else resetSetting(UNSENT);
    } catch {
        // Storage is full or blocked: the scrobble is lost, playback isn't.
    }
};

const same = (a: Unsent, b: Unsent) =>
    a.service === b.service && a.timestamp === b.timestamp && a.track.id === b.track.id;

export const keepUnsent = (item: Unsent): void => save([...getSetting(UNSENT), item]);

const busy = new Set<ScrobbleServiceId>();

/** Sends what a service missed, oldest first, and stops at the first failure so a service that's down isn't hammered. */
export const sendUnsent = async (service: Scrobbler, now: () => number): Promise<void> => {
    if (busy.has(service.id)) return;
    busy.add(service.id);
    try {
        for (const item of getSetting(UNSENT).filter((x) => x.service === service.id)) {
            const wanted = service.isActive() && now() / 1000 - item.timestamp < MAX_AGE_SEC;
            if (wanted) {
                try {
                    await service.scrobble(item.track, item.timestamp);
                } catch (error) {
                    if (worthRetrying(error)) return;
                }
            }
            save(getSetting(UNSENT).filter((x) => !same(x, item)));
        }
    } finally {
        busy.delete(service.id);
    }
};
