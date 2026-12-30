import type { Album, Artist, Track } from '../types';
import { getAlbum } from '../api/catalog';
import { searchAlbums, searchArtists, searchTracks } from '../api/search';

export interface ImportSearch {
    tracks(query: string, signal?: AbortSignal): Promise<Track[]>;
    albums(query: string, signal?: AbortSignal): Promise<Album[]>;
    artists(query: string, signal?: AbortSignal): Promise<Artist[]>;
    albumTracks(id: string, signal?: AbortSignal): Promise<Track[]>;
}

export const catalogImportSearch: ImportSearch = {
    tracks: (query, signal) => searchTracks(query, { signal }),
    albums: (query, signal) => searchAlbums(query, { signal }),
    artists: (query, signal) => searchArtists(query, { signal }),
    albumTracks: async (id, signal) => (await getAlbum(id, { signal })).tracks,
};
