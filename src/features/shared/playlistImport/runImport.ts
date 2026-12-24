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
    toLiked: boolean;
}

export interface ImportOutcome {
    tracks: Track[];
    missing: MissingTrack[];
    failed: number;
    librarySummary: string | null;
}

export const librarySummary = (added: Omit<LibraryImportResult, 'failed'>, missingCount: number): string => {
    const parts = [
        added.tracks > 0 ? i18n.t('common.entities.track', { count: added.tracks }) : null,
        added.albums > 0 ? i18n.t('common.entities.album', { count: added.albums }) : null,
        added.artists > 0 ? i18n.t('common.entities.artist', { count: added.artists }) : null,
        added.playlists > 0 ? i18n.t('common.entities.playlist', { count: added.playlists }) : null,
    ].filter((part): part is string => part !== null);
    const items = parts.length
        ? formatList(parts, { type: 'unit', style: 'short' })
        : i18n.t('shared.import.nothingNew');
    return missingCount > 0
        ? i18n.t('shared.import.librarySummaryMissing', { items, count: missingCount })
        : i18n.t('shared.import.librarySummary', { items });
};

export const runImport = async (
    { kind, file, strictAlbumMatch, toLiked }: ImportRequest,
    onProgress: ProgressHandler,
    signal: AbortSignal
): Promise<ImportOutcome> => {
    const text = await file.text();
    if (kind !== 'csv') {
        const result = await importPlaylistFile(kind, text, { onProgress, signal });
        return { tracks: result.tracks, missing: result.missingTracks, failed: result.failed, librarySummary: null };
    }
    const result = await importCsv(text, { onProgress, signal, strictArtistMatch: true, strictAlbumMatch });
    const missing = result.missingItems.map((item) => ({
        title: item.title,
        artist: item.artist,
        album: item.album,
    }));
    const { failed } = result;
    if (toLiked || !isLibraryImport(result)) return { tracks: result.tracks, missing, failed, librarySummary: null };
    onProgress({
        current: result.total,
        total: result.total,
        label: i18n.t('shared.import.addingToLibrary'),
        detail: '',
    });
    const added = await importToLibrary(result);
    return {
        tracks: result.looseTracks,
        missing,
        failed: failed + added.failed,
        librarySummary: librarySummary(added, result.missingItems.length),
    };
};
