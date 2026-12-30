import type { Track } from '@/engine/types';
import { compareText } from '@/i18n/format';
import type { MessageKey } from '@/i18n/keys';
import { getTrackArtists } from '@/lib/track';

export type PlaylistSort = 'custom' | 'recent' | 'title' | 'artist' | 'album';

export const SORT_OPTIONS: readonly { value: PlaylistSort; label: MessageKey }[] = [
    { value: 'custom', label: 'library.userPlaylist.sort.custom' },
    { value: 'recent', label: 'library.userPlaylist.sort.recent' },
    { value: 'title', label: 'library.userPlaylist.sort.title' },
    { value: 'artist', label: 'library.userPlaylist.sort.artist' },
    { value: 'album', label: 'library.userPlaylist.sort.album' },
];

const compare: Record<Exclude<PlaylistSort, 'custom' | 'recent'>, (a: Track, b: Track) => number> = {
    title: (a, b) => compareText(a.title, b.title),
    artist: (a, b) => compareText(getTrackArtists(a), getTrackArtists(b)),
    album: (a, b) =>
        compareText(a.album?.title ?? '', b.album?.title ?? '') ||
        a.discNumber - b.discNumber ||
        a.trackNumber - b.trackNumber,
};

// Songs without a date were added before dates were kept; new songs go last, so later ones are newer.
const newestFirst = (tracks: readonly Track[]): Track[] =>
    [...tracks].reverse().sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0));

export const sortTracks = (tracks: readonly Track[], sort: PlaylistSort): readonly Track[] => {
    if (sort === 'custom') return tracks;
    return sort === 'recent' ? newestFirst(tracks) : [...tracks].sort(compare[sort]);
};
