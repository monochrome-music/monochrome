import { openAudioUrl } from '@/engine/api/direct-audio';
import { resolveListenId } from '@/engine/api/listen';
import type { ListenResponse } from '@/engine/api/listen-source';
import { activeSource, isRateLimit, suspendSource, type SourceKey } from '@/engine/api/source-choice';
import { customTrackCover } from '@/engine/covers';
import { embeddedLyricsText, fetchLyrics, type LyricsData } from '@/engine/lyrics';
import { getSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { ListenDescriptor, Track } from '@/engine/types';
import { delay, isAbortError } from '@/lib/async';
import { losslessKind } from './codec';
import { coverForTags, getCoverBlob } from './cover';
import { FfmpegError, isInterruptedDownload } from './errors';
import { streamQuality, type DownloadQuality } from './formats';
import { extensionFromBlob, type AudioExtension } from './media';
import { buildTagData, loadAlbumContext, withAlbumPosition, type AlbumContext } from './metadata';
import { applyAudioPostProcessing, type ProcessedAudio } from './postprocess';
import type { TrackProgressListener } from './progress';
import { getDownloadSettings } from './settings';
import { hedgeFailure, readHedged, type HedgeMode } from './hedge';
import { openAlternate, openListen } from './source';
import { contentLength, readBodyWithWatchdog, type BytesListener } from './stream';
import { writeAudioTags } from './taglib';

export interface TrackDownloadOptions {
    signal?: AbortSignal;
    onProgress?: TrackProgressListener;
    context?: AlbumContext;
    hedge?: HedgeMode;
}

interface TrackDownload {
    blob: Blob;
    extension: AudioExtension;
    lyrics: LyricsData | null;
    context: AlbumContext;
    track: Track;
    lossy: boolean;
    source: SourceKey | null;
}

const SOURCE_ROUNDS = 3;
const LOSSLESS_RETRIES = 2;
const LOSSLESS_RETRY_MS = 1500;
const FALLBACK_TYPE = 'audio/flac';

const directUrl = (track: Track): string | null => (track.source.type === 'catalog' ? null : track.source.audioUrl);

const toBlob = (chunks: Uint8Array<ArrayBuffer>[], response: Response) =>
    new Blob(chunks, { type: response.headers.get('Content-Type') || FALLBACK_TYPE });

const readResponse = async (
    response: Response,
    onBytes: BytesListener,
    signal: AbortSignal | undefined,
    descriptor: ListenDescriptor | null,
    hedge?: HedgeMode
): Promise<Blob> => {
    const totalBytes = contentLength(response);
    onBytes(0, totalBytes);
    if (!response.body) {
        const blob = await response.blob();
        onBytes(blob.size, blob.size);
        return blob;
    }
    if (!descriptor || !hedge)
        return toBlob(await readBodyWithWatchdog(response.body, { signal, totalBytes, onProgress: onBytes }), response);
    const won = await readHedged(response, response.body, {
        signal,
        totalBytes,
        mode: hedge,
        onProgress: onBytes,
        openAlternate: (laneSignal) => openAlternate(descriptor, laneSignal),
    });
    return toBlob(won.chunks, won.response);
};

interface OpenLossless {
    signal: AbortSignal | undefined;
    from: number;
    failed: string | null;
    only: SourceKey | null;
}

const openLossless = async (
    listenId: string,
    { signal, from, failed, only }: OpenLossless
): Promise<ListenResponse> => {
    const first = await openListen(listenId, 'LOSSLESS', { signal, from, failed, only });
    if (only) return first;
    let rid = first.descriptor.rid;
    for (let retry = 1; retry <= LOSSLESS_RETRIES && first.descriptor.quality !== 'LOSSLESS' && rid; retry++) {
        await delay(LOSSLESS_RETRY_MS * retry, signal);
        const next = await openListen(listenId, 'LOSSLESS', {
            signal,
            from: first.descriptor.attempt + retry,
            failed: rid,
        }).catch(() => null);
        signal?.throwIfAborted();
        if (!next) break;
        const unwanted = next.descriptor.quality === 'LOSSLESS' ? first : next;
        unwanted.response.body?.cancel().catch(() => undefined);
        if (unwanted === first) return next;
        rid = next.descriptor.rid;
    }
    return first;
};

const downloadFrom = async (
    listenId: string,
    only: SourceKey | null,
    quality: DownloadQuality,
    onBytes: BytesListener,
    signal: AbortSignal | undefined,
    hedge: HedgeMode | undefined
): Promise<Blob> => {
    let from = 0;
    let failed: string | null = null;
    let lastError: unknown = null;
    let lossy: Blob | null = null;
    const wanted = streamQuality(quality);
    for (let round = 0; round < SOURCE_ROUNDS; round++) {
        let opened: ListenResponse;
        try {
            opened = await (wanted === 'LOSSLESS'
                ? openLossless(listenId, { signal, from, failed, only })
                : openListen(listenId, wanted, { signal, from, failed, only }));
        } catch (error) {
            if (lossy && !signal?.aborted) return lossy;
            throw signal?.aborted ? error : (lastError ?? error);
        }
        try {
            const blob = await readResponse(opened.response, onBytes, signal, opened.descriptor, hedge);
            const claimed = wanted === 'LOSSLESS' && opened.descriptor.quality === 'LOSSLESS';
            if (!claimed || (await losslessKind(blob))) return blob;
            lossy ??= blob;
            failed = opened.descriptor.rid ?? failed;
            from = opened.descriptor.attempt + 1;
        } catch (error) {
            if (signal?.aborted) throw error;
            lastError = error;
            if (hedgeFailure(error)?.lane === 'alternate') continue;
            failed = opened.descriptor.rid ?? failed;
            from = opened.descriptor.attempt + 1;
        }
    }
    if (lossy) return lossy;
    throw lastError ?? new Error('Download failed');
};

interface Downloaded {
    blob: Blob;
    source: SourceKey | null;
}

const downloadListen = async (
    track: Track,
    quality: DownloadQuality,
    onBytes: BytesListener,
    signal: AbortSignal | undefined,
    hedge: HedgeMode | undefined
): Promise<Downloaded> => {
    const listenId = await resolveListenId(track, signal ? { signal } : {});
    const chosen = activeSource(track.id);
    if (chosen) {
        try {
            return { blob: await downloadFrom(listenId, chosen, quality, onBytes, signal, hedge), source: chosen };
        } catch (error) {
            if (signal?.aborted || isRateLimit(error)) throw error;
            suspendSource(track, chosen);
        }
    }
    return { blob: await downloadFrom(listenId, null, quality, onBytes, signal, hedge), source: null };
};

const download = async (track: Track, quality: DownloadQuality, options: TrackDownloadOptions): Promise<Downloaded> => {
    const { signal } = options;
    const onBytes: BytesListener = (receivedBytes, totalBytes) =>
        options.onProgress?.({ phase: 'downloading', receivedBytes, totalBytes });
    const url = directUrl(track);
    if (!url) return downloadListen(track, quality, onBytes, signal, options.hedge);
    const response = await fetch(await openAudioUrl(url), signal ? { signal } : {});
    if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
    return { blob: await readResponse(response, onBytes, signal, null), source: null };
};

const passthrough = (error: unknown) =>
    isAbortError(error) || isInterruptedDownload(error) || error instanceof FfmpegError;

export const downloadTrackBlob = async (
    source: Track,
    quality: DownloadQuality,
    options: TrackDownloadOptions = {}
): Promise<TrackDownload> => {
    const { signal, onProgress } = options;
    onProgress?.({ phase: 'resolving' });
    const withLyrics = getSetting(SETTINGS.lyricsWithDownloads);
    const context = options.context ?? (await loadAlbumContext(source, signal));
    const track = withAlbumPosition(source, context);
    const coverPromise = getCoverBlob(
        track.album?.cover ?? context.album?.cover,
        signal,
        customTrackCover(track)?.blob
    );
    const lyricsPromise = withLyrics ? fetchLyrics(track, signal ? { signal } : {}).catch(() => null) : null;
    let audio: ProcessedAudio;
    let servedFrom: SourceKey | null;
    try {
        const downloaded = await download(track, quality, options);
        const raw = downloaded.blob;
        servedFrom = downloaded.source;
        onProgress?.({ phase: 'converting', percent: null });
        audio = await applyAudioPostProcessing(raw, {
            quality,
            ...(signal ? { signal } : {}),
            ...(onProgress ? { onProgress: ({ percent }) => onProgress({ phase: 'converting', percent }) } : {}),
        });
    } catch (error) {
        if (passthrough(error)) throw error;
        throw new Error(error instanceof Error ? error.message : 'Download failed', { cause: error });
    }
    signal?.throwIfAborted();
    onProgress?.({ phase: 'tagging' });
    const lyrics = lyricsPromise ? await lyricsPromise : null;
    const tags = buildTagData({
        track,
        context,
        cover: await coverForTags(await coverPromise),
        lyrics: embeddedLyricsText(lyrics),
        writeArtistsSeparately: getDownloadSettings().writeArtistsSeparately,
    });
    const tagged = await writeAudioTags(audio.blob, tags).catch(() => audio.blob);
    signal?.throwIfAborted();
    return {
        blob: tagged,
        extension: await extensionFromBlob(tagged),
        lyrics,
        context,
        track,
        lossy: audio.lossy,
        source: servedFrom,
    };
};
