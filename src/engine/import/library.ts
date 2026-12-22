import { addFavorites } from '../storage/favorites';
import { emitLibraryChange } from '../storage/events';
import { createPlaylists } from '../storage/playlists';
import type { CsvImportResult } from './csv-import';

export interface LibraryImportResult {
    tracks: number;
    albums: number;
    artists: number;
    playlists: number;
}

export const importToLibrary = async (result: CsvImportResult): Promise<LibraryImportResult> => {
    const { favorites } = result;
    const lists = [...result.playlists].filter(([, tracks]) => tracks.length > 0);
    const added: LibraryImportResult = { tracks: 0, albums: 0, artists: 0, playlists: 0 };
    try {
        added.tracks = await addFavorites(
            'track',
            result.tracks.filter(({ id }) => favorites.track.has(id))
        );
        added.albums = await addFavorites('album', result.albums);
        added.artists = await addFavorites('artist', result.artists);
        await createPlaylists(lists);
        added.playlists = lists.length;
    } finally {
        emitLibraryChange({ type: 'import', push: true });
    }
    return added;
};
