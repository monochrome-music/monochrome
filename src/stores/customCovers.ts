import { create } from 'zustand';
import {
    albumCoverUrl,
    coverUrl,
    customCoverKey,
    podcastCoverUrl,
    subscribeCustomCovers,
    targetCoverUrl,
    trackCoverUrl,
    type CoverTarget,
} from '@/engine/covers';

interface Covers {
    cover: typeof coverUrl;
    album: typeof albumCoverUrl;
    podcast: typeof podcastCoverUrl;
    track: typeof trackCoverUrl;
    target: typeof targetCoverUrl;
    isCustom: (target: CoverTarget) => boolean;
}

const resolvers = (): Covers => ({
    cover: (id, size) => coverUrl(id, size),
    album: (album, size) => albumCoverUrl(album, size),
    podcast: (podcast, size) => podcastCoverUrl(podcast, size),
    track: (track, size) => trackCoverUrl(track, size),
    target: (target, size) => targetCoverUrl(target, size),
    isCustom: (target) => customCoverKey(target) !== null,
});

export const useCovers = create<Covers>(resolvers);

subscribeCustomCovers(() => useCovers.setState(resolvers()));
