import {
    importCsv,
    importLink,
    importPlaylistFile,
    importToLibrary,
    isLibraryImport,
    type LibraryImportResult,
    type MissingTrack,
    type PlaylistFormat,
    type ProgressHandler,
} from '@/engine/import';
import type { PlaylistLink, Track } from '@/engine/types';
import { i18n } from '@/i18n';
import { formatList } from '@/i18n/format';

export type FileKind = 'csv' | PlaylistFormat;
export type ImportKind = 'link' | FileKind;

interface ImportRequest {
    kind: ImportKind;
    file: File | null;
    url: string;
    strictAlbumMatch: boolean;
    toLiked: boolean;
}

export interface ImportOutcome {
    tracks: Track[];
    missing: MissingTrack[];
    failed: number;
    librarySummary: string | null;
    link?: PlaylistLink;
    title?: string;
    partial?: { count: number; service: string } | null;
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
    { kind, file, url, strictAlbumMatch, toLiked }: ImportRequest,
    onProgress: ProgressHandler,
    signal: AbortSignal
): Promise<ImportOutcome | null> => {
    if (kind === 'link') return { ...(await importLink(url, { onProgress, signal })), librarySummary: null };
    if (!file) return null;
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
