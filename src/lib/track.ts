import { i18n } from '@/i18n';

interface NamedArtist {
    name?: string | null;
}

interface TrackLike {
    title?: string | null;
    version?: string | null;
    artist?: NamedArtist | null;
    artists?: readonly (NamedArtist | string)[] | null;
}

export const getTrackTitle = (
    track: TrackLike | null | undefined,
    { fallback = i18n.t('engine.unknown.title') } = {}
): string => {
    if (!track?.title) return fallback;
    return track.version ? `${track.title} (${track.version})` : track.title;
};

const artistName = (artist: NamedArtist | string): string => (typeof artist === 'string' ? artist : artist.name || '');

export const getTrackArtists = (
    track: TrackLike | null | undefined,
    { fallback = i18n.t('engine.unknown.artist') } = {}
): string => (track?.artists?.length ? track.artists.map(artistName).join(', ') : fallback);

const FEAT_PATTERN = /\(\s*(?:feat\.?|ft\.?|with)\s+(.+?)\s*\)/gi;

export const getFullArtistArray = (track: TrackLike): string[] => {
    const known = track.artists?.length
        ? track.artists.map(artistName).filter(Boolean)
        : track.artist?.name
          ? [track.artist.name]
          : [];
    const seen = new Set(known.map((name) => name.toLowerCase()));
    for (const match of (track.title ?? '').matchAll(FEAT_PATTERN)) {
        for (const name of (match[1] ?? '').split(/\s*[,&]\s*/)) {
            const trimmed = name.trim();
            if (!trimmed || seen.has(trimmed.toLowerCase())) continue;
            seen.add(trimmed.toLowerCase());
            known.push(trimmed);
        }
    }
    return known;
};

const toPositiveInt = (value: unknown): number | null => {
    const parsed = parseInt(String(value), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

interface DiscLike {
    volumeNumber?: unknown;
    discNumber?: unknown;
    mediaNumber?: unknown;
    disc_number?: unknown;
}

export const getTrackDiscNumber = (track: DiscLike | null | undefined): number | null => {
    for (const candidate of [track?.volumeNumber, track?.discNumber, track?.mediaNumber, track?.disc_number]) {
        const parsed = toPositiveInt(candidate);
        if (parsed) return parsed;
    }
    return null;
};
