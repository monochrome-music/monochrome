import { buildLrc, buildTtml } from '@/engine/lyrics';
import type { Track } from '@/engine/types';
import { formatPathTemplate } from '@/lib/template';
import { buildTrackFilename, releaseYear, withExtension } from './filename';
import type { DownloadQuality } from './formats';
import { albumArtistName } from './metadata';
import type { TrackProgressListener } from './progress';
import { getDownloadSettings } from './settings';
import { downloadTrackBlob } from './track';
import { writerEntry, type DownloadWriter, type WriterEntry } from './writers';

interface SingleDownloadResult {
    blob: Blob;
    path: string;
    lossy: boolean;
}

interface SingleDownloadOptions {
    signal: AbortSignal;
    onProgress?: TrackProgressListener;
}

export const runSingleDownload = async (
    source: Track,
    quality: DownloadQuality,
    writer: DownloadWriter,
    { signal, onProgress }: SingleDownloadOptions
): Promise<SingleDownloadResult> => {
    const { track, blob, extension, context, lyrics, lossy } = await downloadTrackBlob(source, quality, {
        signal,
        hedge: 'single',
        ...(onProgress ? { onProgress } : {}),
    });
    const settings = getDownloadSettings();
    const filename = buildTrackFilename(settings.filenameTemplate, track, extension).split('/').pop() ?? '';
    const folder = formatPathTemplate(settings.folderTemplate, {
        albumTitle: track.album?.title ?? context.album?.title ?? null,
        albumArtist: albumArtistName(context) || track.artist.name,
        year: releaseYear(track.album?.releaseDate ?? context.album?.releaseDate),
    });
    const path = folder ? `${folder}/${filename}` : filename;
    const lrc = lyrics ? buildLrc(lyrics, track) : null;
    const ttml = lyrics ? buildTtml(lyrics, track) : null;
    const entries: WriterEntry[] = [
        writerEntry(path, blob),
        ...(lrc ? [writerEntry(withExtension(path, 'lrc'), lrc)] : []),
        ...(ttml ? [writerEntry(withExtension(path, 'ttml'), ttml)] : []),
    ];
    await writer.write(
        (async function* () {
            yield* entries;
        })()
    );
    return { blob, path, lossy };
};
