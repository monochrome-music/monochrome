import type { Album, Artist, Track } from '../types';
import { i18n } from '@/i18n';
import type { MessageKey } from '@/i18n/keys';
import { isAbortError } from '@/lib/async';
import { readCsvDocument, type CsvFormat, type CsvItem } from './csv';
import { findBestMatch, findNamedAlbum, isIsrcMatch, isOnAlbum, searchArtists, searchTitle } from './match';
import { patientSearch, resolveAll, type Resolved } from './resolve';
import { catalogImportSearch, type ImportSearch } from './search';
import type { ImportOptions, MissingItem, ProgressHandler } from './types';

export interface CsvImportResult {
    format: CsvFormat;
    tracks: Track[];
    albums: Album[];
    artists: Artist[];
    favorites: { track: Set<string>; album: Set<string>; artist: Set<string> };
    playlists: Map<string, Track[]>;
    looseTracks: Track[];
    missingItems: MissingItem[];
    failed: number;
    total: number;
}

type CsvOptions = ImportOptions & { onProgress?: ProgressHandler; search?: ImportSearch };

const IMPORT_DETAILS: Record<CsvItem['type'], MessageKey> = {
    track: 'engine.import.importingTrack',
    album: 'engine.import.importingAlbum',
    artist: 'engine.import.importingArtist',
};

type Match = { type: 'track'; item: Track } | { type: 'album'; item: Album } | { type: 'artist'; item: Artist };

export type TrackQuery = Pick<CsvItem, 'title' | 'artist' | 'album' | 'isrc' | 'explicit'>;

const findTrack = async (item: TrackQuery, search: ImportSearch, options: CsvOptions): Promise<Track | null> => {
    if (!item.title || !item.artist) {
        if (!item.isrc) return null;
        const hits = await search.tracks(item.isrc, options.signal);
        return hits.find((track) => isIsrcMatch(track.isrc, item.isrc)) ?? null;
    }
    const match = (candidates: readonly Track[]) =>
        findBestMatch(
            candidates,
            { title: item.title, artist: item.artist, album: item.album, isrc: item.isrc, explicit: item.explicit },
            { strictArtistMatch: options.strictArtistMatch, strictAlbumMatch: options.strictAlbumMatch }
        );
    const shorter = searchTitle(item.title);
    const artists = searchArtists(item.artist);
    const searchTitles = async (): Promise<{ hits: Track[]; best: Track | null }> => {
        for (const artist of artists) {
            const exact = await search.tracks(`"${item.title}" ${artist}`, options.signal);
            const best = match(exact);
            if (best) return { hits: exact, best };
            if (shorter === item.title) continue;
            const loose = await search.tracks(`${shorter} ${artist}`, options.signal);
            const looseBest = match(loose);
            if (looseBest) return { hits: loose, best: looseBest };
        }
        return { hits: [], best: null };
    };
    const { hits, best } = await searchTitles();
    const settled = (track: Track | null) =>
        track && (item.album ? isOnAlbum(track, item.album) : !item.isrc || isIsrcMatch(track.isrc, item.isrc));
    if (settled(best)) return best;
    // Search ranks common titles poorly, so look inside the album named in the file, then for the exact recording.
    try {
        let pool = hits;
        if (item.album) {
            const albums = await search.albums(`${item.album} ${artists[0]}`, options.signal);
            const album = findNamedAlbum(albums, item.album, item.artist);
            if (album) pool = [...pool, ...(await search.albumTracks(album.id, options.signal))];
            const onAlbum = match(pool);
            if (settled(onAlbum)) return onAlbum;
        }
        if (item.isrc && !pool.some((track) => isIsrcMatch(track.isrc, item.isrc))) {
            const recordings = await search.tracks(item.isrc, options.signal);
            pool = [...pool, ...recordings.filter((track) => isIsrcMatch(track.isrc, item.isrc))];
        }
        return match(pool);
    } catch (error) {
        if (!best || isAbortError(error)) throw error;
        return best;
    }
};

const findAlbum = async (item: CsvItem, search: ImportSearch, signal?: AbortSignal): Promise<Album | null> =>
    item.artist && item.album ? ((await search.albums(`"${item.album}" ${item.artist}`, signal))[0] ?? null) : null;

const findArtist = async (item: CsvItem, search: ImportSearch, signal?: AbortSignal): Promise<Artist | null> =>
    item.artist ? ((await search.artists(item.artist, signal))[0] ?? null) : null;

const missing = (item: CsvItem): MissingItem =>
    item.type === 'track'
        ? { type: 'track', title: item.title, artist: item.artist, album: item.album, isrc: item.isrc }
        : item.type === 'album'
          ? { type: 'album', title: item.album, artist: item.artist }
          : { type: 'artist', title: item.artist, artist: item.artist };

const findItem = async (item: CsvItem, search: ImportSearch, options: CsvOptions): Promise<Match | null> => {
    if (item.type === 'track') {
        const found = await findTrack(item, search, options);
        return found && { type: 'track', item: found };
    }
    if (item.type === 'album') {
        const found = await findAlbum(item, search, options.signal);
        return found && { type: 'album', item: found };
    }
    const found = await findArtist(item, search, options.signal);
    return found && { type: 'artist', item: found };
};

const addMatch = (result: CsvImportResult, { favorite, playlistName }: CsvItem, match: Match): void => {
    if (favorite) result.favorites[match.type].add(match.item.id);
    if (match.type === 'album') result.albums.push(match.item);
    else if (match.type === 'artist') result.artists.push(match.item);
    else {
        result.tracks.push(match.item);
        if (playlistName) {
            const list = result.playlists.get(playlistName);
            if (list) list.push(match.item);
            else result.playlists.set(playlistName, [match.item]);
        } else if (!favorite) result.looseTracks.push(match.item);
    }
};

const lookupKey = ({ type, title, artist, album, isrc, explicit }: CsvItem): string =>
    JSON.stringify([type, title, artist, album, isrc, explicit]).toLowerCase();

const requireRows = (text: string) => {
    const document = readCsvDocument(text);
    if (!document.usable && document.headers.length) {
        throw new Error(i18n.t('engine.import.unknownColumns', { columns: document.headers.slice(0, 6).join(', ') }));
    }
    if (!document.items.length) throw new Error(i18n.t('engine.import.emptyFile'));
    return document;
};

export const importCsv = async (text: string, options: CsvOptions = {}): Promise<CsvImportResult> => {
    const { format, items } = requireRows(text);
    const search = patientSearch(options.search ?? catalogImportSearch, options.retryDelayMs);
    const result: CsvImportResult = {
        format,
        tracks: [],
        albums: [],
        artists: [],
        favorites: { track: new Set(), album: new Set(), artist: new Set() },
        playlists: new Map(),
        looseTracks: [],
        missingItems: [],
        failed: 0,
        total: items.length,
    };
    const matches = await resolveAll(items, (item) => findItem(item, search, options), {
        keyOf: lookupKey,
        signal: options.signal,
        onStart: (item, done) =>
            options.onProgress?.({
                current: done,
                total: items.length,
                label: item.title || item.artist || item.album || i18n.t('engine.import.unknownItem'),
                detail: i18n.t(IMPORT_DETAILS[item.type]),
            }),
    });
    items.forEach((item, index) => {
        const match = matches[index];
        if (match?.ok && match.value) return addMatch(result, item, match.value);
        if (!match?.ok) result.failed += 1;
        result.missingItems.push(missing(item));
    });
    return result;
};

export const importTracks = (items: readonly TrackQuery[], options: CsvOptions = {}): Promise<Resolved<Track>[]> => {
    const search = patientSearch(options.search ?? catalogImportSearch, options.retryDelayMs);
    return resolveAll(items, (item) => findTrack(item, search, options), {
        keyOf: ({ title, artist, album, isrc, explicit }) =>
            JSON.stringify([title, artist, album, isrc, explicit]).toLowerCase(),
        signal: options.signal,
        onStart: (item, done) =>
            options.onProgress?.({
                current: done,
                total: items.length,
                label: item.title,
                detail: i18n.t('engine.import.importingTrack'),
            }),
    });
};

export const isLibraryImport = (result: CsvImportResult): boolean =>
    result.albums.length > 0 || result.artists.length > 0 || result.playlists.size > 1;
