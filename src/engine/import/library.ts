import { insertFavorites } from '../storage/favorites';
import { emitLibraryChange } from '../storage/events';
import { createPlaylists } from '../storage/playlists';
import type { Track } from '../types';
import type { CsvImportResult } from './csv-import';

export interface LibraryImportResult {
    tracks: number;
    albums: number;
    artists: number;
    playlists: number;
    failed: number;
}

export const importToLibrary = async (result: CsvImportResult): Promise<LibraryImportResult> => {
    const { favorites } = result;
    const lists = [...result.playlists].filter(([, tracks]) => tracks.length > 0);
    const added: LibraryImportResult = { tracks: 0, albums: 0, artists: 0, playlists: 0, failed: 0 };
    const onInvalid = () => added.failed++;
    try {
        added.tracks = await insertFavorites(
            'track',
            result.tracks.filter(({ id }) => favorites.track.has(id)),
            { onInvalid }
        );
        added.albums = await insertFavorites('album', result.albums, { onInvalid });
        added.artists = await insertFavorites('artist', result.artists, { onInvalid });
        await createPlaylists(lists);
        added.playlists = lists.length;
    } finally {
        emitLibraryChange({ type: 'import', push: true });
    }
    return added;
};

export const importToLiked = async (tracks: readonly Track[]): Promise<{ added: number; failed: number }> => {
    let failed = 0;
    const added = await insertFavorites('track', [...tracks].reverse(), { onInvalid: () => failed++ });
    if (added) emitLibraryChange({ type: 'import', push: true });
    return { added, failed };
};
