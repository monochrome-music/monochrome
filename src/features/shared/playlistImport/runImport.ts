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
import { i18n } from '@/i18n';
import { formatList } from '@/i18n/format';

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

const ADDING = {
    track: 'shared.import.addingTrack',
    album: 'shared.import.addingAlbum',
    artist: 'shared.import.addingArtist',
    playlist: 'shared.import.creatingPlaylist',
} as const;

export const librarySummary = (added: LibraryImportResult, missingCount: number): string => {
    const parts = [
        added.tracks.added > 0 ? i18n.t('common.entities.track', { count: added.tracks.added }) : null,
        added.albums.added > 0 ? i18n.t('common.entities.album', { count: added.albums.added }) : null,
        added.artists.added > 0 ? i18n.t('common.entities.artist', { count: added.artists.added }) : null,
        added.playlists.created > 0 ? i18n.t('common.entities.playlist', { count: added.playlists.created }) : null,
    ].filter((part): part is string => part !== null);
    const items = parts.length
        ? formatList(parts, { type: 'unit', style: 'short' })
        : i18n.t('shared.import.nothingNew');
    return missingCount > 0
        ? i18n.t('shared.import.librarySummaryMissing', { items, count: missingCount })
        : i18n.t('shared.import.librarySummary', { items });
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
    onProgress({
        current: result.total,
        total: result.total,
        label: i18n.t('shared.import.addingToLibrary'),
        detail: '',
    });
    const added = await importToLibrary(result, {
        favoriteTracks: false,
        favoriteAlbums: false,
        favoriteArtists: false,
        onProgress: ({ action, item }) =>
            onProgress({
                current: result.total,
                total: result.total,
                label: i18n.t(ADDING[action], { item }),
                detail: '',
            }),
    });
    return { tracks: result.tracks, missing, librarySummary: librarySummary(added, result.missingItems.length) };
};
