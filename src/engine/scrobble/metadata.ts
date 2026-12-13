import type { Track } from '../types';

const UNKNOWN_ARTIST = 'Unknown Artist';
const STRICT_FEATURE_SPLIT = /\s*[&]\s*|\s+feat\.?\s+|\s+ft\.?\s+|\s+featuring\s+|\s+with\s+|\s+x\s+/i;
const LOOSE_FEATURE_SPLIT = /\s*[&]\s*|\s+feat\.?\s*|\s+ft\.?\s*|\s+featuring\s+|\s+with\s+|\s+x\s+/i;

export type ArtistMode = 'full' | 'strict' | 'loose';

export const scrobbleArtist = (track: Track, mode: ArtistMode = 'full'): string => {
    const name = track.artist.name || track.artists[0]?.name || UNKNOWN_ARTIST;
    if (mode === 'full') return name;
    const primary = name.split(mode === 'strict' ? STRICT_FEATURE_SPLIT : LOOSE_FEATURE_SPLIT)[0]?.trim();
    return primary || UNKNOWN_ARTIST;
};

interface TrackFields {
    album?: string;
    duration?: number;
    trackNumber?: number;
}

export const trackFields = (track: Track): TrackFields => {
    const fields: TrackFields = {};
    if (track.album?.title) fields.album = track.album.title;
    if (track.duration) fields.duration = Math.floor(track.duration);
    if (track.trackNumber) fields.trackNumber = track.trackNumber;
    return fields;
};
