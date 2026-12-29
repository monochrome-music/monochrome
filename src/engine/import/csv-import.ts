import type { Album, Artist, Track } from '../types';
import { i18n } from '@/i18n';
import type { MessageKey } from '@/i18n/keys';
import { readCsvDocument, type CsvFormat, type CsvItem } from './csv';
import { findBestMatch, isIsrcMatch, searchArtists, searchTitle } from './match';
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
    for (const artist of searchArtists(item.artist)) {
        const exact = match(await search.tracks(`"${item.title}" ${artist}`, options.signal));
        if (exact) return exact;
        if (shorter === item.title) continue;
        const loose = match(await search.tracks(`${shorter} ${artist}`, options.signal));
        if (loose) return loose;
    }
    return null;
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
