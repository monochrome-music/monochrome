import type { Track } from '@/engine/types';
import { compareText } from '@/i18n/format';
import type { MessageKey } from '@/i18n/keys';
import { getTrackArtists } from '@/lib/track';

export type PlaylistSort = 'custom' | 'title' | 'artist' | 'album';

export const SORT_OPTIONS: readonly { value: PlaylistSort; label: MessageKey }[] = [
    { value: 'custom', label: 'library.userPlaylist.sort.custom' },
    { value: 'title', label: 'library.userPlaylist.sort.title' },
    { value: 'artist', label: 'library.userPlaylist.sort.artist' },
    { value: 'album', label: 'library.userPlaylist.sort.album' },
];

const compare: Record<Exclude<PlaylistSort, 'custom'>, (a: Track, b: Track) => number> = {
    title: (a, b) => compareText(a.title, b.title),
    artist: (a, b) => compareText(getTrackArtists(a), getTrackArtists(b)),
    album: (a, b) =>
        compareText(a.album?.title ?? '', b.album?.title ?? '') ||
        a.discNumber - b.discNumber ||
        a.trackNumber - b.trackNumber,
};

export const sortTracks = (tracks: readonly Track[], sort: PlaylistSort): readonly Track[] =>
    sort === 'custom' ? tracks : [...tracks].sort(compare[sort]);
