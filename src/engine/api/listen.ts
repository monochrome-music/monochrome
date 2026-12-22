import type { ListenDescriptor, Quality, Track } from '../types';
import { shouldHideTrack } from '../storage/content-blocking';
import { matchCatalogTrack, withLabels } from './catalog';
import { ContentBlockedError, NoSourceError } from './errors';
import type { RequestOptions } from './http';
import { requestPlay, type ListenOptions } from './listen-source';
import { activeSource, isRateLimit, suspendSource } from './source-choice';

export { fetchListen, requestPlay, reportPlay } from './listen-source';

const SNOWFLAKE = /^\d{17,20}$/;
const PREFIXED = /^(?:newapi|fallback2?|default|pooh|senl|x):[\w-]+$/;

const catalogId = (id: string, track?: Pick<Track, 'recordingId'> | null): string | null => {
    if (SNOWFLAKE.test(id)) return id;
    const linked = track?.recordingId;
    if (linked && SNOWFLAKE.test(linked)) return linked;
    const stripped = id.replace(/^(?:tracks|mono):(?:track:)?/, '');
    if (SNOWFLAKE.test(stripped)) return stripped;
    return PREFIXED.test(id) ? id : null;
};

export const resolveListenId = async (track: Track, options: RequestOptions = {}): Promise<string> => {
    const [checked = track] = await withLabels([track], options);
    if (shouldHideTrack(checked)) throw new ContentBlockedError();
    if (checked.source.type !== 'catalog') throw new NoSourceError();
    const direct = catalogId(checked.id, checked);
    if (direct) return direct;
    const match = await matchCatalogTrack(
        {
            title: checked.title,
            artist: checked.artist.name,
            isrc: checked.isrc,
            duration: checked.duration,
            explicit: checked.explicit,
        },
        options
    );
    if (!match) throw new NoSourceError();
    return catalogId(match.id, match) ?? match.id;
};

export const prepareListen = async (
    track: Track,
    quality: Quality,
    { attempt = 0, failed = null, signal }: ListenOptions = {}
): Promise<ListenDescriptor> => {
    const id = await resolveListenId(track, signal ? { signal } : {});
    const options = { attempt, ...(signal ? { signal } : {}) };
    const only = activeSource(track.id);
    if (only) {
        try {
            return await requestPlay(id, quality, { ...options, failed, only });
        } catch (error) {
            if (!(error instanceof NoSourceError) || isRateLimit(error)) throw error;
            suspendSource(track, only);
            return requestPlay(id, quality, options);
        }
    }
    return requestPlay(id, quality, { ...options, failed });
};
