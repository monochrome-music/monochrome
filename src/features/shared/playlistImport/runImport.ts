import {
    importCsv,
    importPlaylistFile,
    importToLibrary,
    isLibraryImport,
    type LibraryImportResult,
    type MissingTrack,
    type PlaylistFormat,
    type ProgressHandler,
} from '@/engine/import';
import type { Track } from '@/engine/types';

export type ImportKind = 'csv' | PlaylistFormat;

interface ImportRequest {
    kind: ImportKind;
    file: File;
    strictAlbumMatch: boolean;
}

export interface ImportOutcome {
    tracks: Track[];
    missing: MissingTrack[];
    librarySummary: string | null;
}

const count = (value: number, noun: string): string | null => (value > 0 ? `${value} ${noun}` : null);

export const librarySummary = (added: LibraryImportResult, missingCount: number): string => {
    const parts = [
        count(added.tracks.added, 'tracks'),
        count(added.albums.added, 'albums'),
        count(added.artists.added, 'artists'),
        count(added.playlists.created, 'playlists'),
    ].filter(Boolean);
    const missing = missingCount > 0 ? ` ${missingCount} items could not be found.` : '';
    return `Imported to library: ${parts.join(', ') || 'nothing new'}.${missing}`;
};

export const runImport = async (
    { kind, file, strictAlbumMatch }: ImportRequest,
    onProgress: ProgressHandler,
    signal: AbortSignal
): Promise<ImportOutcome> => {
    const text = await file.text();
    if (kind !== 'csv') {
        const result = await importPlaylistFile(kind, text, { onProgress, signal });
        return { tracks: result.tracks, missing: result.missingTracks, librarySummary: null };
    }
    const result = await importCsv(text, { onProgress, signal, strictArtistMatch: true, strictAlbumMatch });
    const missing = result.missingItems.filter((item) => item.type === 'track');
    if (!isLibraryImport(result)) return { tracks: result.tracks, missing, librarySummary: null };
    onProgress({ current: result.total, total: result.total, label: 'Adding to library...', detail: '' });
    const added = await importToLibrary(result, {
        favoriteTracks: false,
        favoriteAlbums: false,
        favoriteArtists: false,
        onProgress: ({ action, item }) =>
            onProgress({
                current: result.total,
                total: result.total,
                label: action === 'playlist' ? `Creating playlist: ${item}` : `Adding ${action}: ${item}`,
                detail: '',
            }),
    });
    return { tracks: result.tracks, missing, librarySummary: librarySummary(added, result.missingItems.length) };
};
