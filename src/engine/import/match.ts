import { explicitFit, hasUnwantedVersion, preferExplicit } from '@/lib/track-version';
import type { Album, Track } from '../types';

const normalizeIsrc = (isrc: string | null | undefined): string =>
    (isrc || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();

export const isIsrcMatch = (a: string | null | undefined, b: string | null | undefined): boolean => {
    const left = normalizeIsrc(a);
    return left.length > 0 && left === normalizeIsrc(b);
};

const normalizeForMatch = (value: string | null | undefined): string =>
    (value || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

const tokenize = (value: string): Set<string> =>
    new Set(
        value
            .toLowerCase()
            .replace(/[^\p{L}\p{N}]/gu, ' ')
            .trim()
            .split(/\s+/)
            .filter(Boolean)
    );

export const stringSimilarity = (a: string | null | undefined, b: string | null | undefined): number => {
    const na = normalizeForMatch(a);
    const nb = normalizeForMatch(b);
    if (!na || !nb) return 0;
    if (na === nb) return 1;
    if (na.includes(nb) || nb.includes(na)) return 0.85;
    const ta = tokenize(a ?? '');
    const tb = tokenize(b ?? '');
    if (!ta.size || !tb.size) return 0;
    let common = 0;
    for (const token of ta) if (tb.has(token)) common++;
    return common / Math.max(ta.size, tb.size);
};

export const baseTitle = (title: string): string =>
    title
        .replace(/\s*[([](?:feat|ft|featuring|with)\b[^)\]]*[)\]]/gi, '')
        .replace(/\s+-\s+.*(?:remaster|version|mix|mono|stereo).*$/i, '')
        .trim() || title;

export const searchTitle = (title: string): string => baseTitle(title).replace(/\s+-\s+[^-]*\bedit\s*$/i, '');

export const searchArtists = (artist: string): string[] => {
    const names = artist
        .split(';')
        .map((name) => name.trim())
        .filter(Boolean);
    return names.length ? names.slice(0, 2) : [artist];
};

const EDITION =
    /\s*(?:[([][^)\]]*\b(?:deluxe|edition|remaster(?:ed)?|expanded|anniversary|bonus|version|reissue)\b[^)\]]*[)\]]|-\s+(?:single|ep))\s*$/i;

const albumKey = (title: string): string => normalizeForMatch(title) || title.trim().toLowerCase();

const albumFit = (a: string | null | undefined, b: string | null | undefined): 0 | 1 | 2 => {
    if (!a?.trim() || !b?.trim()) return 0;
    const [coreA, coreB] = [a, b].map((title) => albumKey(title.replace(EDITION, '') || title));
    if (coreA !== coreB) return 0;
    return albumKey(a) === albumKey(b) ? 2 : 1;
};

export const isOnAlbum = (track: Track, album: string | null | undefined): boolean =>
    albumFit(track.album?.title, album) > 0;

export const findNamedAlbum = (albums: readonly Album[], title: string, artist: string): Album | null => {
    const byArtist = albums.filter(
        (album) =>
            /^various artists$/i.test(album.artist?.name ?? '') ||
            splitArtists(artist).some((name) => stringSimilarity(album.artist?.name, name) >= MIN_ARTIST)
    );
    return (
        byArtist.find((album) => albumFit(album.title, title) === 2) ??
        byArtist.find((album) => albumFit(album.title, title) === 1) ??
        null
    );
};

const splitArtists = (value: string): string[] =>
    value
        .split(/[,;&]| and | feat\.? | featuring /i)
        .map((s) => s.trim())
        .filter(Boolean);

const artistNames = (track: Track): string[] => {
    const names = track.artists.map((a) => a.name).filter(Boolean);
    return names.length ? names : track.artist.name ? [track.artist.name] : [];
};

interface MatchQuery {
    title: string;
    artist: string;
    album?: string;
    isrc?: string;
    explicit?: boolean | null;
}

interface MatchOptions {
    strictArtistMatch?: boolean;
    strictAlbumMatch?: boolean;
}

const scoreTrack = (track: Track, query: MatchQuery) => {
    const titleScore = stringSimilarity(track.title, query.title);
    const names = artistNames(track);
    let artistScore = 0;
    for (const target of splitArtists(query.artist)) {
        for (const name of names) artistScore = Math.max(artistScore, stringSimilarity(name, target));
    }
    if (names.length) artistScore = Math.max(artistScore, stringSimilarity(names.join(' '), query.artist));
    const albumScore = query.album ? stringSimilarity(track.album?.title, query.album) : 0;
    return { score: titleScore * 0.5 + artistScore * 0.4 + albumScore * 0.1, titleScore, artistScore, albumScore };
};

const isSameSong = (track: Track, query: MatchQuery): boolean => {
    const title = `${track.title} ${track.version ?? ''}`;
    return (
        normalizeForMatch(baseTitle(track.title)) === normalizeForMatch(baseTitle(query.title)) &&
        !hasUnwantedVersion(title, query.title) &&
        !hasUnwantedVersion(query.title, title) &&
        scoreTrack(track, query).artistScore >= MIN_ARTIST
    );
};

const findOnAlbum = (candidates: readonly Track[], query: MatchQuery, isrcHit: Track | undefined): Track | null => {
    if (!query.album || !query.title || !query.artist) return null;
    const wanted = query.explicit ?? (isrcHit?.explicit || null);
    let best: Track | null = null;
    let bestScore = -Infinity;
    for (const track of candidates) {
        const fit = albumFit(track.album?.title, query.album);
        const sameIsrc = isIsrcMatch(track.isrc, query.isrc);
        if (!fit || (wanted && !track.explicit) || !(sameIsrc || isSameSong(track, query))) continue;
        const score = fit * 2 + (sameIsrc ? 1 : 0) + explicitFit(track, wanted) * 0.05;
        if (score > bestScore) {
            bestScore = score;
            best = track;
        }
    }
    return best;
};

const MIN_TITLE = 0.5;
const MIN_ARTIST = 0.5;
const MIN_ALBUM = 0.5;
const MIN_SCORE = 0.55;

export const findBestMatch = (
    candidates: readonly Track[],
    query: MatchQuery,
    options: MatchOptions = {}
): Track | null => {
    if (!candidates.length) return null;
    // Compilations carry the same ISRC as the original, so the album named in the file comes first.
    const isrcHit = candidates.find((track) => isIsrcMatch(track.isrc, query.isrc));
    const hit = findOnAlbum(candidates, query, isrcHit) ?? isrcHit;
    if (hit) return hit;
    if (!query.title) return null;
    const eligible: { track: Track; explicit: boolean; score: number }[] = [];
    for (const track of candidates) {
        if (hasUnwantedVersion(track.title, query.title)) continue;
        const { score, titleScore, artistScore, albumScore } = scoreTrack(track, query);
        if (titleScore < MIN_TITLE) continue;
        if (options.strictArtistMatch && query.artist && artistScore < MIN_ARTIST) continue;
        if (options.strictAlbumMatch && query.album && albumScore < MIN_ALBUM) continue;
        eligible.push({ track, explicit: track.explicit, score });
    }
    let best: (typeof eligible)[number] | null = null;
    let bestScore = -Infinity;
    for (const entry of preferExplicit(eligible, query.explicit)) {
        const score = entry.score + explicitFit(entry, query.explicit) * 0.05;
        if (score > bestScore) {
            bestScore = score;
            best = entry;
        }
    }
    return best && best.score >= MIN_SCORE ? best.track : null;
};
