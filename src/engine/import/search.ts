import type { Album, Artist, Track } from '../types';
import { searchAlbums, searchArtists, searchTracks } from '../api/search';
import { delay } from '@/lib/async';
import type { ImportOptions } from './types';

export interface ImportSearch {
    tracks(query: string, signal?: AbortSignal): Promise<Track[]>;
    albums(query: string, signal?: AbortSignal): Promise<Album[]>;
    artists(query: string, signal?: AbortSignal): Promise<Artist[]>;
}

export const catalogImportSearch: ImportSearch = {
    tracks: (query, signal) => searchTracks(query, { signal }),
    albums: (query, signal) => searchAlbums(query, { signal }),
    artists: (query, signal) => searchArtists(query, { signal }),
};

const DEFAULT_ROW_DELAY_MS = 300;

export const rowPause = async ({ signal, rowDelayMs = DEFAULT_ROW_DELAY_MS }: ImportOptions): Promise<void> => {
    signal?.throwIfAborted();
    if (rowDelayMs > 0) await delay(rowDelayMs);
    signal?.throwIfAborted();
};
