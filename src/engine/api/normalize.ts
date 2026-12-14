import { cleanString, textOf } from '@/lib/text';
import { explicitFit, hasUnwantedVersion } from '@/lib/track-version';
import type { Album, Artist, ArtistRef, Copyright, SearchResults, Track } from '../types';
import type { RawArtist, RawArtistRef, RawCopyright, RawRelease, RawSearch, RawTrack } from './raw';

const UNKNOWN_ARTIST = 'Unknown Artist';

const toCopyrights = (raw: RawCopyright[] | undefined): Copyright[] =>
    Array.isArray(raw)
        ? raw.flatMap((c) => {
              const text = textOf(c);
              if (!text) return [];
              return c.type ? [{ text, type: c.type }] : [{ text }];
          })
        : [];

const toSeconds = (duration: number | undefined): number => {
    const value = duration || 0;
    return value > 1000 ? Math.round(value / 1000) : Math.round(value);
};

const refFromRaw = (artist: RawArtistRef): ArtistRef => ({
    id: artist.artistId || artist.id || '',
    name: artist.name || artist.displayName || UNKNOWN_ARTIST,
});

const artistRefs = (item: { artistIds?: string[]; artistNames?: string[]; artists?: RawArtistRef[] }): ArtistRef[] => {
    if (Array.isArray(item.artists) && item.artists.length) return item.artists.map(refFromRaw);
    const ids = item.artistIds ?? [];
    const names = item.artistNames ?? [];
    const count = Math.max(ids.length, names.length);
    return Array.from({ length: count }, (_, i) => ({
        id: ids[i] ?? '',
        name: names[i] || UNKNOWN_ARTIST,
    }));
};

const primaryArtist = (artists: ArtistRef[]): ArtistRef => artists[0] ?? { id: '', name: UNKNOWN_ARTIST };

export const normalizeTrack = (raw: RawTrack): Track => {
    const artists = artistRefs(raw);
    const copyrights = toCopyrights(raw.copyrights);
    const releaseId = raw.releaseId || '';
    return {
        kind: 'track',
        id: raw.trackId || raw.id || '',
        title: raw.title || 'Unknown Title',
        version: raw.version || null,
        duration: toSeconds(raw.duration),
        explicit: Boolean(raw.explicit),
        isrc: raw.isrc || null,
        artist: primaryArtist(artists),
        artists: artists.length ? artists : [primaryArtist(artists)],
        album: releaseId
            ? {
                  id: releaseId,
                  title: raw.albumTitle || raw.releaseTitle || '',
                  cover: raw.artwork || raw.cover || null,
                  releaseDate: raw.releaseDate || null,
                  label: textOf(raw.label),
                  copyright: textOf(raw.copyright) || copyrights[0]?.text || null,
              }
            : null,
        trackNumber: raw.trackNumber || 0,
        discNumber: raw.discNumber || 1,
        unavailable: raw.playable === false,
        audioQuality: 'LOSSLESS',
        recordingId: raw.recordingId || null,
        copyrights,
        source: { type: 'catalog' },
    };
};

export const normalizeAlbum = (raw: RawRelease): Album => {
    const artists = artistRefs(raw);
    const copyrights = toCopyrights(raw.copyrights);
    return {
        kind: 'album',
        id: raw.releaseId || raw.id || '',
        title: raw.title || 'Unknown Album',
        artist: primaryArtist(artists),
        artists: artists.length ? artists : [primaryArtist(artists)],
        cover: raw.artwork || raw.cover || null,
        explicit: Boolean(raw.explicit),
        releaseDate: raw.releaseDate || null,
        numberOfTracks: raw.trackCount || raw.tracks?.length || 0,
        type: raw.releaseType || 'ALBUM',
        upc: raw.upc || raw.gtin || null,
        label: textOf(raw.label),
        copyright: copyrights[0]?.text || null,
        copyrights,
        description: raw.description || null,
    };
};

export const normalizeArtist = (raw: RawArtist): Artist => ({
    kind: 'artist',
    id: raw.artistId || raw.id || '',
    name: raw.displayName || raw.name || UNKNOWN_ARTIST,
    picture: raw.avatar || raw.picture || null,
    banner: raw.banner || null,
    biography: raw.bio || raw.biography || null,
    genres: Array.isArray(raw.genres) ? raw.genres : [],
});

export const normalizeSearch = (raw: RawSearch): SearchResults => ({
    tracks: (raw.tracks ?? []).map(normalizeTrack),
    albums: (raw.releases ?? []).map(normalizeAlbum),
    artists: (raw.artists ?? []).map(normalizeArtist),
});

export interface MatchTarget {
    title: string;
    artist?: string | null;
    isrc?: string | null;
    duration?: number | null;
    explicit?: boolean | null;
}

const isOtherVersion = (candidate: Track, target: MatchTarget, targetDuration: number): boolean => {
    if (hasUnwantedVersion(candidate.title, target.title)) return true;
    if (targetDuration <= 0 || candidate.duration <= 0) return false;
    return Math.abs(targetDuration - candidate.duration) > Math.max(10, targetDuration * 0.05);
};

export const scoreTrackCandidate = (candidate: Track, target: MatchTarget): number => {
    const targetIsrc = (target.isrc || '').trim().toLowerCase();
    const candidateIsrc = (candidate.isrc || '').trim().toLowerCase();
    if (targetIsrc && candidateIsrc && targetIsrc === candidateIsrc) return 200;

    const targetDuration = toSeconds(target.duration ?? 0);
    if (isOtherVersion(candidate, target, targetDuration)) return 0;

    let score = 0;
    const targetTitle = cleanString(target.title);
    const candidateTitle = cleanString(candidate.title);
    if (targetTitle && candidateTitle) {
        if (targetTitle === candidateTitle) score += 100;
        else if (targetTitle.includes(candidateTitle) || candidateTitle.includes(targetTitle)) score += 65;
    }

    const targetArtist = cleanString(target.artist);
    if (targetArtist) {
        const names = candidate.artists.map((artist) => cleanString(artist.name));
        if (names.some((name) => name === targetArtist || name.includes(targetArtist) || targetArtist.includes(name))) {
            score += 50;
        }
    }

    if (targetDuration > 0 && candidate.duration > 0) {
        const diff = Math.abs(targetDuration - candidate.duration);
        if (diff <= 3) score += 25;
        else if (diff <= 7) score += 10;
    }
    if (score > 0) score += explicitFit(candidate, target.explicit) * 15;
    return Math.max(0, score);
};
