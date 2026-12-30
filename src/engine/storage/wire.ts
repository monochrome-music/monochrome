import { toSeconds } from '@/lib/duration';
import { normalizeQualityToken } from '@/lib/quality';
import { textOf as text } from '@/lib/text';
import { trackerAudioUrl } from '@/lib/trackerAudio';
import type {
    Album,
    AlbumRef,
    Artist,
    ArtistRef,
    Favorite,
    FavoriteItems,
    FavoriteKind,
    Mix,
    Playlist,
    Track,
    TrackerInfo,
    TrackSource,
    Video,
} from '../types';

import type {
    Key,
    StoredAlbum,
    StoredAlbumRef,
    StoredArtist,
    StoredArtistRef,
    StoredItems,
    StoredMix,
    StoredPlaylist,
    StoredTrack,
    StoredVideo,
} from './stored';

const UNKNOWN_ARTIST = 'Unknown Artist';

const ref = (raw: StoredArtistRef | null | undefined): ArtistRef => ({
    id: String(raw?.id ?? ''),
    name: raw?.name || UNKNOWN_ARTIST,
});

const refs = (list: StoredArtistRef[] | undefined, primary: StoredArtistRef | null | undefined): ArtistRef[] => {
    if (Array.isArray(list) && list.length) return list.map(ref);
    return [ref(primary)];
};

const storeRef = (artist: ArtistRef): StoredArtistRef => ({ id: artist.id, name: artist.name });

const trackerInfo = (raw: Partial<TrackerInfo> | null | undefined): TrackerInfo => ({
    sheetId: raw?.sheetId ?? '',
    artistName: raw?.artistName ?? '',
    era: raw?.era ?? '',
    timeline: raw?.timeline ?? '',
    description: raw?.description ?? '',
    sourceUrl: raw?.sourceUrl ?? '',
    category: raw?.category ?? '',
    quality: raw?.quality ?? '',
    availableLength: raw?.availableLength ?? '',
});

const decodeSource = (raw: StoredTrack): TrackSource => {
    const id = String(raw.id);
    if (raw.isTracker || id.startsWith('tracker-')) {
        const tracker = trackerInfo(raw.trackerInfo);
        return { type: 'tracker', audioUrl: raw.audioUrl ?? trackerAudioUrl(tracker.sourceUrl), tracker };
    }
    if (raw.isPodcast || id.startsWith('podcast')) {
        return {
            type: 'podcast',
            audioUrl: raw.enclosureUrl || raw.audioUrl || '',
            mimeType: raw.enclosureType || 'audio/mpeg',
            feedId: String(raw.feedId ?? ''),
            publishedAt: Number(raw.publishedAt) || 0,
        };
    }
    return { type: 'catalog' };
};

const encodeSource = (source: TrackSource): Partial<StoredTrack> => {
    if (source.type === 'tracker') return { isTracker: true, trackerInfo: source.tracker, audioUrl: source.audioUrl };
    if (source.type === 'podcast') {
        return {
            isPodcast: true,
            enclosureUrl: source.audioUrl,
            enclosureType: source.mimeType,
            feedId: source.feedId,
            publishedAt: source.publishedAt,
        };
    }
    return {};
};

const decodeAlbumRef = (raw: StoredAlbumRef | null | undefined, copyright: string | null): AlbumRef | null =>
    raw && raw.id !== undefined && raw.id !== null
        ? {
              id: String(raw.id),
              title: raw.title ?? '',
              cover: raw.cover ?? null,
              releaseDate: raw.releaseDate ?? null,
              label: text(raw.label),
              copyright: text(raw.copyright) ?? copyright,
          }
        : null;

export const decodeTrack = (raw: StoredTrack): Track => {
    const addedAt = Number(raw.addedAt) || 0;
    const artists = refs(raw.artists, raw.artist);
    const copyright = text(raw.copyright);
    return {
        kind: 'track',
        id: String(raw.id),
        title: text(raw.title) || 'Unknown Title',
        version: text(raw.version),
        duration: toSeconds(raw.duration),
        explicit: Boolean(raw.explicit),
        isrc: raw.isrc ?? null,
        artist: raw.artist ? ref(raw.artist) : (artists[0] ?? ref(null)),
        artists,
        album: decodeAlbumRef(raw.album, copyright),
        trackNumber: Number(raw.trackNumber) || 0,
        discNumber: Number(raw.discNumber ?? raw.volumeNumber) || 1,
        unavailable: Boolean(raw.unavailable),
        audioQuality: normalizeQualityToken(raw.audioQuality) ?? 'LOSSLESS',
        recordingId: raw.recordingId ?? null,
        copyrights: Array.isArray(raw.copyrights)
            ? raw.copyrights.flatMap((entry) => {
                  const value = text(entry);
                  return value ? [{ text: value }] : [];
              })
            : copyright
              ? [{ text: copyright }]
              : [],
        source: decodeSource(raw),
        ...(addedAt && { addedAt }),
    };
};

export const encodeTrack = (track: Track): StoredTrack => ({
    id: track.id,
    title: track.title,
    duration: track.duration,
    explicit: track.explicit,
    artist: storeRef(track.artist),
    artists: track.artists.map(storeRef),
    album: track.album
        ? {
              id: track.album.id,
              title: track.album.title,
              cover: track.album.cover,
              releaseDate: track.album.releaseDate,
              label: track.album.label,
              copyright: track.album.copyright,
          }
        : null,
    copyright: track.copyrights[0]?.text ?? track.album?.copyright ?? null,
    copyrights: track.copyrights,
    isrc: track.isrc,
    trackNumber: track.trackNumber,
    discNumber: track.discNumber,
    version: track.version,
    audioQuality: track.audioQuality,
    recordingId: track.recordingId,
    unavailable: track.unavailable,
    ...(track.addedAt && { addedAt: track.addedAt }),
    ...encodeSource(track.source),
});

const decodeAlbum = (raw: StoredAlbum): Album => {
    const artists = refs(raw.artists, raw.artist);
    return {
        kind: 'album',
        id: String(raw.id),
        title: raw.title || 'Unknown Album',
        artist: raw.artist ? ref(raw.artist) : (artists[0] ?? ref(null)),
        artists,
        cover: raw.cover ?? null,
        explicit: Boolean(raw.explicit),
        releaseDate: raw.releaseDate ?? null,
        numberOfTracks: Number(raw.numberOfTracks) || 0,
        type: raw.type || 'ALBUM',
        upc: raw.upc ?? null,
        label: raw.label ?? null,
        copyright: raw.copyright ?? null,
        copyrights: raw.copyright ? [{ text: raw.copyright }] : [],
        description: null,
    };
};

const encodeAlbum = (album: Album): StoredAlbum => ({
    id: album.id,
    title: album.title,
    cover: album.cover,
    releaseDate: album.releaseDate,
    explicit: album.explicit,
    artist: storeRef(album.artist),
    artists: album.artists.map(storeRef),
    type: album.type,
    numberOfTracks: album.numberOfTracks,
    label: album.label,
    copyright: album.copyright,
    upc: album.upc,
});

const decodeArtist = (raw: StoredArtist): Artist => ({
    kind: 'artist',
    id: String(raw.id),
    name: raw.name || UNKNOWN_ARTIST,
    picture: raw.picture ?? null,
    banner: null,
    biography: null,
    genres: [],
});

const decodePlaylist = (raw: StoredPlaylist): Playlist => ({
    kind: 'playlist',
    id: String(raw.uuid),
    title: raw.title || 'Untitled Playlist',
    description: raw.description ?? null,
    image: raw.image ?? null,
    numberOfTracks: Number(raw.numberOfTracks) || 0,
    creator: raw.user?.name ?? null,
});

const decodeMix = (raw: StoredMix): Mix => ({
    kind: 'mix',
    id: String(raw.id),
    title: raw.title || '',
    subTitle: raw.subTitle ?? null,
    description: raw.description ?? null,
    mixType: raw.mixType ?? null,
    cover: raw.cover ?? null,
});

const decodeVideo = (raw: StoredVideo): Video => ({
    kind: 'video',
    id: String(raw.id),
    title: raw.title || 'Unknown Title',
    duration: toSeconds(raw.duration),
    image: raw.image ?? null,
    artist: raw.artist ? ref(raw.artist) : null,
    artists: Array.isArray(raw.artists) ? raw.artists.map(ref) : [],
});

const decoders: { [K in FavoriteKind]: (raw: StoredItems[K]) => FavoriteItems[K] } = {
    track: decodeTrack,
    album: decodeAlbum,
    artist: decodeArtist,
    playlist: decodePlaylist,
    mix: decodeMix,
    video: decodeVideo,
};

const encoders: { [K in FavoriteKind]: (item: FavoriteItems[K]) => StoredItems[K] } = {
    track: encodeTrack,
    album: encodeAlbum,
    artist: (a) => ({ id: a.id, name: a.name, picture: a.picture }),
    playlist: (p) => ({
        uuid: p.id,
        title: p.title,
        description: p.description,
        image: p.image,
        numberOfTracks: p.numberOfTracks,
        user: p.creator ? { name: p.creator } : null,
    }),
    mix: (m) => ({
        id: m.id,
        title: m.title,
        subTitle: m.subTitle,
        description: m.description,
        mixType: m.mixType,
        cover: m.cover,
    }),
    video: (v) => ({
        id: v.id,
        type: 'video',
        title: v.title,
        duration: v.duration,
        image: v.image,
        artist: v.artist ? storeRef(v.artist) : null,
        artists: v.artists.map(storeRef),
    }),
};

export const favoriteKey = <K extends FavoriteKind>(kind: K, raw: StoredItems[K]): Key =>
    kind === 'playlist' ? (raw as StoredPlaylist).uuid : (raw as StoredTrack).id;

export const decodeItem = <K extends FavoriteKind>(kind: K, raw: StoredItems[K]): FavoriteItems[K] =>
    decoders[kind](raw);

export const decodeFavorite = <K extends FavoriteKind>(kind: K, raw: StoredItems[K]): Favorite<K> =>
    ({ ...decodeItem(kind, raw), addedAt: Number(raw.addedAt) || 0 }) as Favorite<K>;

export const encodeFavorite = <K extends FavoriteKind>(
    kind: K,
    item: FavoriteItems[K],
    addedAt: number
): StoredItems[K] => ({
    ...encoders[kind](item),
    addedAt,
});
