import type { Track } from '@/engine/types';
import { getTrackArtists } from '@/lib/track';

export type PlaylistSort = 'custom' | 'title' | 'artist' | 'album';

export const SORT_OPTIONS: readonly { value: PlaylistSort; label: string }[] = [
    { value: 'custom', label: 'Playlist order' },
    { value: 'title', label: 'Title (A-Z)' },
    { value: 'artist', label: 'Artist (A-Z)' },
    { value: 'album', label: 'Album (A-Z)' },
];

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

const compare: Record<Exclude<PlaylistSort, 'custom'>, (a: Track, b: Track) => number> = {
    title: (a, b) => collator.compare(a.title, b.title),
    artist: (a, b) => collator.compare(getTrackArtists(a), getTrackArtists(b)),
    album: (a, b) =>
        collator.compare(a.album?.title ?? '', b.album?.title ?? '') ||
        a.discNumber - b.discNumber ||
        a.trackNumber - b.trackNumber,
};

export const sortTracks = (tracks: readonly Track[], sort: PlaylistSort): readonly Track[] =>
    sort === 'custom' ? tracks : [...tracks].sort(compare[sort]);
