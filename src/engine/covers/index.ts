import { imageUrl } from '@/engine/api/images';
import type { Id, Track } from '@/engine/types';
import {
    albumCoverTarget,
    customCover,
    customCoverById,
    customTrackCover,
    podcastCoverTarget,
    type CoverTarget,
} from './custom';

export {
    albumCoverTarget,
    CoverSaveError,
    customCover,
    customCoverKey,
    customTrackCover,
    loadCustomCovers,
    podcastCoverTarget,
    resetCustomCover,
    setCustomCover,
    subscribeCustomCovers,
    trackCoverTarget,
    type CoverTarget,
} from './custom';
export { NotAnImageError } from './image';

const original = (id: string | null | undefined, size: number): string | null => (id ? imageUrl(id, size) : null);

export const coverUrl = (id: string | null | undefined, size = 320): string | null =>
    customCoverById(id)?.url ?? original(id, size);

export const targetCoverUrl = (target: CoverTarget, size = 320): string | null =>
    customCover(target)?.url ?? coverUrl(target.cover, size);

export const albumCoverUrl = (album: { id: Id; cover?: string | null }, size = 320): string | null =>
    targetCoverUrl(albumCoverTarget(album), size);

export const podcastCoverUrl = (podcast: { id: Id; image?: string | null }, size = 320): string | null =>
    targetCoverUrl(podcastCoverTarget(podcast), size);

export const trackCoverUrl = (track: Track | null | undefined, size = 320): string | null =>
    track ? (customTrackCover(track)?.url ?? original(track.album?.cover, size)) : null;
