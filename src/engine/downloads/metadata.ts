import { getAlbum } from '@/engine/api/catalog';
import type { Album, Track } from '@/engine/types';
import { getFullArtistArray, getTrackDiscNumber, getTrackTitle } from '@/lib/track';
import type { TagCover, TagData } from './taglib';

export interface AlbumContext {
    album: Album | null;
    totalDiscs: number | null;
    tracksOnDisc: ReadonlyMap<number, number>;
    positions: ReadonlyMap<string, Pick<Track, 'trackNumber' | 'discNumber'>>;
}

const albumCache = new Map<string, Promise<AlbumContext>>();

const discOf = (track: Track) => getTrackDiscNumber(track) ?? 1;

export const albumContextFromTracks = (album: Album | null, tracks: readonly Track[]): AlbumContext => {
    const tracksOnDisc = new Map<number, number>();
    const positions = new Map<string, Pick<Track, 'trackNumber' | 'discNumber'>>();
    for (const track of tracks) {
        const disc = discOf(track);
        tracksOnDisc.set(disc, (tracksOnDisc.get(disc) ?? 0) + 1);
        positions.set(track.id, { trackNumber: track.trackNumber, discNumber: track.discNumber });
    }
    return { album, totalDiscs: tracksOnDisc.size ? Math.max(...tracksOnDisc.keys()) : null, tracksOnDisc, positions };
};

const EMPTY: AlbumContext = { album: null, totalDiscs: null, tracksOnDisc: new Map(), positions: new Map() };

export const withAlbumPosition = (track: Track, context: AlbumContext): Track => {
    const position = context.positions.get(track.id);
    return position?.trackNumber ? { ...track, ...position } : track;
};

export const loadAlbumContext = (track: Track, signal?: AbortSignal): Promise<AlbumContext> => {
    const id = track.album?.id;
    if (!id) return Promise.resolve(EMPTY);
    const cached = albumCache.get(id);
    if (cached) return cached;
    const pending = getAlbum(id, signal ? { signal } : {})
        .then((page) => albumContextFromTracks(page.album, page.tracks))
        .catch(() => {
            albumCache.delete(id);
            return EMPTY;
        });
    albumCache.set(id, pending);
    return pending;
};

export const albumArtistName = (context: AlbumContext): string | undefined =>
    context.album?.artist.name || context.album?.artists[0]?.name || undefined;

const defined = <T extends object>(entries: T): T =>
    Object.fromEntries(Object.entries(entries).filter(([, value]) => value !== undefined && value !== null)) as T;

const compact = (record: Record<string, string | undefined>): Record<string, string> =>
    Object.fromEntries(Object.entries(record).filter((entry): entry is [string, string] => !!entry[1]));

interface TagInput {
    track: Track;
    context: AlbumContext;
    cover?: TagCover | undefined;
    lyrics?: string | null;
    writeArtistsSeparately: boolean;
}

export const buildTagData = ({ track, context, cover, lyrics, writeArtistsSeparately }: TagInput): TagData => {
    const disc = discOf(track);
    const album = context.album;
    const releaseDate = (album?.releaseDate || track.album?.releaseDate || '').trim() || undefined;
    return defined({
        title: getTrackTitle(track),
        artists: getFullArtistArray(track),
        writeArtistsSeparately,
        albumTitle: track.album?.title || album?.title || undefined,
        albumArtist: albumArtistName(context),
        trackNumber: track.trackNumber || undefined,
        discNumber: disc,
        totalTracks: context.tracksOnDisc.get(disc) ?? album?.numberOfTracks ?? undefined,
        totalDiscs: context.totalDiscs ?? undefined,
        releaseDate: releaseDate && Number.isFinite(Number(releaseDate.split('-')[0])) ? releaseDate : undefined,
        copyright: track.copyrights[0]?.text || track.album?.copyright || album?.copyright || undefined,
        isrc: track.isrc || undefined,
        upc: album?.upc || undefined,
        explicit: track.explicit,
        lyrics: lyrics || undefined,
        cover,
        extra: compact({
            TIDAL_TRACK_ID: track.id,
            TIDAL_ALBUM_ID: track.album?.id || undefined,
            ALBUM_RELEASE_DATE: releaseDate,
            TIDAL_DATA: JSON.stringify(track, null, 2).replace(/\n/g, '\r\n'),
        }),
    });
};
