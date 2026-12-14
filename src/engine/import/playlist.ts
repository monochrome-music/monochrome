import type { Track } from '../types';
import { i18n } from '@/i18n';
import { isAbortError } from '@/lib/async';
import { PLAYLIST_PARSERS, type PlaylistFormat } from './formats';
import { catalogImportSearch, rowPause, type ImportSearch } from './search';
import type { ImportOptions, PlaylistEntry, ProgressHandler } from './types';

interface PlaylistImportResult {
    tracks: Track[];
    missingTracks: PlaylistEntry[];
}

const resolvePlaylistEntries = async (
    entries: readonly PlaylistEntry[],
    {
        requireArtist = true,
        onProgress,
        search = catalogImportSearch,
        ...options
    }: ImportOptions & {
        requireArtist?: boolean;
        onProgress?: ProgressHandler;
        search?: ImportSearch;
    } = {}
): Promise<PlaylistImportResult> => {
    const tracks: Track[] = [];
    const missingTracks: PlaylistEntry[] = [];
    for (const [index, entry] of entries.entries()) {
        onProgress?.({
            current: index,
            total: entries.length,
            label: entry.title || i18n.t('engine.import.unknownTrack'),
            detail: entry.artist,
        });
        if (!entry.title || (requireArtist && !entry.artist)) continue;
        await rowPause(options);
        try {
            const [first] = await search.tracks(`${entry.title} ${entry.artist}`.trim(), options.signal);
            if (first) tracks.push(first);
            else missingTracks.push(entry);
        } catch (error) {
            if (isAbortError(error)) throw error;
            missingTracks.push(entry);
        }
    }
    return { tracks, missingTracks };
};

export const importPlaylistFile = (
    format: PlaylistFormat,
    input: string,
    options: ImportOptions & { onProgress?: ProgressHandler; search?: ImportSearch } = {}
): Promise<PlaylistImportResult> =>
    resolvePlaylistEntries(PLAYLIST_PARSERS[format](input), { ...options, requireArtist: format !== 'm3u' });
