import type { Track } from '../types';
import { shouldHideTrack } from '../storage/content-blocking';
import { searchTracks } from './search';
import type { RequestOptions } from './http';

const MAX_LENGTH_GAP_S = 3;
const SEARCH_LIMIT = 10;
const MAX_MATCHES = 2;

const REMASTER = /[([\-–]\s*(?:\d{4}\s+)?(?:digital(?:ly)?\s+)?remaster(?:ed)?(?:\s+\d{4})?(?:\s+version)?\s*[)\]]?/gi;
const GUESTS = /[([]\s*(?:feat|ft|featuring)\b[^)\]]*[)\]]|\s(?:(?:feat|ft)\.|featuring\s)[^()[\]-]*/gi;

const letters = (value: string): string =>
    value
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\p{L}\p{M}\p{N}]/gu, '');

const titleKey = ({ title, version }: Track): string => {
    const full = version && !title.toLowerCase().includes(version.toLowerCase()) ? `${title} (${version})` : title;
    return letters(full.replace(REMASTER, ' ').replace(GUESTS, ' '));
};

const isrcOf = (track: Track): string => (track.isrc ?? '').replace(/[^a-z0-9]/gi, '').toLowerCase();

export const isSameSong = (track: Track, other: Track): boolean => {
    const isrc = isrcOf(track);
    if (isrc && isrc === isrcOf(other)) return true;
    const title = titleKey(track);
    const artist = letters(track.artist.name);
    return (
        !!title &&
        !!artist &&
        title === titleKey(other) &&
        [other.artist, ...other.artists].some(({ name }) => letters(name) === artist) &&
        track.explicit === other.explicit &&
        track.duration > 0 &&
        other.duration > 0 &&
        Math.abs(track.duration - other.duration) <= MAX_LENGTH_GAP_S
    );
};

export const findOtherCopies = async (track: Track, options: RequestOptions = {}): Promise<Track[]> => {
    const found = await searchTracks(`${track.artist.name} ${track.title}`, { ...options, limit: SEARCH_LIMIT });
    return found
        .filter(
            (other) =>
                other.id !== track.id && !other.unavailable && !shouldHideTrack(other) && isSameSong(track, other)
        )
        .slice(0, MAX_MATCHES);
};
