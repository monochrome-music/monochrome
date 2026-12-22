import type { Track } from '../types';
import { PLAYLIST_PARSERS, type PlaylistFormat } from './formats';
import { findBestMatch } from './match';
import { patientSearch, resolveAll } from './resolve';
import { catalogImportSearch, type ImportSearch } from './search';
import type { ImportOptions, PlaylistEntry, ProgressHandler } from './types';

interface PlaylistImportResult {
    tracks: Track[];
    missingTracks: PlaylistEntry[];
    failed: number;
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
    const usable = entries.filter((entry) => entry.title && (!requireArtist || entry.artist));
    const patient = patientSearch(search, options.retryDelayMs);
    const find = async (entry: PlaylistEntry): Promise<Track | null> => {
        const hits = await patient.tracks(`${entry.title} ${entry.artist}`.trim(), options.signal);
        return findBestMatch(hits, entry) ?? hits[0] ?? null;
    };
    const matches = await resolveAll(usable, find, {
        keyOf: ({ title, artist, album }) => JSON.stringify([title, artist, album]).toLowerCase(),
        signal: options.signal,
        onStart: (entry, done) =>
            onProgress?.({ current: done, total: usable.length, label: entry.title, detail: entry.artist }),
    });
    const result: PlaylistImportResult = { tracks: [], missingTracks: [], failed: 0 };
    usable.forEach((entry, index) => {
        const match = matches[index];
        if (match?.ok && match.value) return result.tracks.push(match.value);
        if (!match?.ok) result.failed += 1;
        return result.missingTracks.push(entry);
    });
    return result;
};

export const importPlaylistFile = (
    format: PlaylistFormat,
    input: string,
    options: ImportOptions & { onProgress?: ProgressHandler; search?: ImportSearch } = {}
): Promise<PlaylistImportResult> =>
    resolvePlaylistEntries(PLAYLIST_PARSERS[format](input), { ...options, requireArtist: format !== 'm3u' });
