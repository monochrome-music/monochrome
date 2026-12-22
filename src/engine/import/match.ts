import { explicitFit, hasUnwantedVersion, preferExplicit } from '@/lib/track-version';
import type { Track } from '../types';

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

const splitArtists = (value: string): string[] =>
    value
        .split(/[,&]| and | feat\.? | featuring /i)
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
    if (query.isrc) {
        const hit = candidates.find((track) => isIsrcMatch(track.isrc, query.isrc));
        if (hit) return hit;
    }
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
