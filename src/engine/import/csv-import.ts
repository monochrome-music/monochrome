import type { Album, Artist, Track } from '../types';
import { i18n } from '@/i18n';
import type { MessageKey } from '@/i18n/keys';
import { isAbortError } from '@/lib/async';
import { readCsvDocument, type CsvFormat, type CsvItem } from './csv';
import { findBestMatch, isIsrcMatch } from './match';
import { catalogImportSearch, rowPause, type ImportSearch } from './search';
import type { ImportOptions, MissingItem, ProgressHandler } from './types';

export interface CsvImportResult {
    format: CsvFormat;
    tracks: Track[];
    albums: Album[];
    artists: Artist[];
    favorites: { track: Set<string>; album: Set<string>; artist: Set<string> };
    playlists: Map<string, Track[]>;
    missingItems: MissingItem[];
    total: number;
}

type CsvOptions = ImportOptions & { onProgress?: ProgressHandler; search?: ImportSearch };

const IMPORT_DETAILS: Record<CsvItem['type'], MessageKey> = {
    track: 'engine.import.importingTrack',
    album: 'engine.import.importingAlbum',
    artist: 'engine.import.importingArtist',
};

const findTrack = async (item: CsvItem, search: ImportSearch, options: CsvOptions): Promise<Track | null> => {
    if (item.isrc) {
        try {
            const hit = (await search.tracks(item.isrc, options.signal)).find((t) => isIsrcMatch(t.isrc, item.isrc));
            if (hit) return hit;
        } catch (error) {
            if (isAbortError(error)) throw error;
        }
    }
    if (!item.title || !item.artist) return null;
    const candidates = await search.tracks(`"${item.title}" ${item.artist}`, options.signal);
    return findBestMatch(
        candidates,
        { title: item.title, artist: item.artist, album: item.album, isrc: item.isrc, explicit: item.explicit },
        { strictArtistMatch: options.strictArtistMatch, strictAlbumMatch: options.strictAlbumMatch }
    );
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

const addItem = async (
    result: CsvImportResult,
    item: CsvItem,
    search: ImportSearch,
    options: CsvOptions
): Promise<boolean> => {
    if (item.type === 'track') {
        const track = await findTrack(item, search, options);
        if (!track) return false;
        result.tracks.push(track);
        if (item.favorite) result.favorites.track.add(track.id);
        if (item.playlistName) {
            result.playlists.set(item.playlistName, [...(result.playlists.get(item.playlistName) ?? []), track]);
        }
        return true;
    }
    if (item.type === 'album') {
        const album = await findAlbum(item, search, options.signal);
        if (!album) return false;
        result.albums.push(album);
        if (item.favorite) result.favorites.album.add(album.id);
        return true;
    }
    const artist = await findArtist(item, search, options.signal);
    if (!artist) return false;
    result.artists.push(artist);
    if (item.favorite) result.favorites.artist.add(artist.id);
    return true;
};

export const importCsv = async (text: string, options: CsvOptions = {}): Promise<CsvImportResult> => {
    const { format, items } = readCsvDocument(text);
    const search = options.search ?? catalogImportSearch;
    const result: CsvImportResult = {
        format,
        tracks: [],
        albums: [],
        artists: [],
        favorites: { track: new Set(), album: new Set(), artist: new Set() },
        playlists: new Map(),
        missingItems: [],
        total: items.length,
    };
    for (const [index, item] of items.entries()) {
        options.onProgress?.({
            current: index,
            total: items.length,
            label: item.title || item.artist || item.album || i18n.t('engine.import.unknownItem'),
            detail: i18n.t(IMPORT_DETAILS[item.type]),
        });
        await rowPause(options);
        try {
            if (!(await addItem(result, item, search, options))) result.missingItems.push(missing(item));
        } catch (error) {
            if (isAbortError(error)) throw error;
            result.missingItems.push(missing(item));
        }
    }
    return result;
};

export const isLibraryImport = (result: CsvImportResult): boolean =>
    result.albums.length > 0 || result.artists.length > 0 || result.playlists.size > 1;
