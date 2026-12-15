//js/downloads.js
import {
    buildTrackFilename,
    sanitizeForFilename,
    RATE_LIMIT_ERROR_MESSAGE,
    getTrackArtists,
    getTrackTitle,
    formatPathTemplate,
    getCoverBlob,
    getExtensionFromBlob,
    escapeHtml,
    getTrackDiscNumber,
} from './utils.js';
import { lyricsSettings, playlistSettings } from './storage.js';
import { generateM3U, generateM3U8, generateCUE, generateNFO, generateJSON } from './playlist-generator.js';
import {
    ZipStreamWriter,
    ZipBlobWriter,
    FolderPickerWriter,
    SequentialFileWriter,
    FallbackWriter,
    isFileSystemWriteBroken,
} from './bulk-download-writer.ts';
import { FfmpegProgress } from './ffmpeg.types.js';
import { DownloadProgress, ProgressMessage, SegmentedDownloadProgress } from './progressEvents.js';
import { db } from './db.js';
import { BulkDownloadMethod, modernSettings } from './ModernSettings.js';
import { SVG_CLOSE } from './icons.ts';
import { COVER_PLACEHOLDER, coverQuery, coverQueryAttr, knownCover } from './covers.js';
import { MusicAPI } from './music-api.js';
import { LyricsManager } from './lyrics.js';
import { ensureNotificationContainer, cleanupNotificationContainerIfEmpty, showNotification } from './notifications.js';

export { showNotification };

const downloadTasks = new Map();
const bulkDownloadTasks = new Map();
const ongoingDownloads = new Set();

/** Yields the LRC and TTML files of a track when lyric downloads are on. Missing lyrics never fail a download. */
async function* lyricsEntries(track, filename, lyricsManager, toPath) {
    if (!lyricsManager || !lyricsSettings.shouldDownloadLyrics()) return;
    try {
        const lyricsData = await lyricsManager.fetchLyrics(track.id, track);
        if (!lyricsData) return;
        const files = [
            ['.lrc', lyricsManager.generateLRCContent(lyricsData, track)],
            ['.ttml', lyricsManager.generateTTMLContent(lyricsData, track)],
        ];
        for (const [extension, input] of files) {
            if (!input) continue;
            yield { name: toPath(filename.replace(/\.[^.]+$/, extension)), lastModified: new Date(), input };
        }
    } catch (error) {
        console.warn('Lyrics were left out of the download:', error);
    }
}

/** Wraps a single {@link WriterEntry}-like object as an AsyncIterable for use with IBulkDownloadWriter.write(). */
async function* singleWriterEntry(entry) {
    yield entry;
}

const BULK_CONCURRENCY = 6;
const RETRY_CONCURRENCY = 2;
const SPEED_WINDOW_MS = 3000;
const bulkSpeeds = new WeakMap();

function formatSpeed(bytesPerSec) {
    if (bytesPerSec >= 1024 ** 2) return `${(bytesPerSec / 1024 ** 2).toFixed(1)} MB/s`;
    return `${Math.max(0, Math.round(bytesPerSec / 1024))} KB/s`;
}

/** Counts a failed track of a bulk download and records its title for summary reporting. */
function recordTrackFailure(stats, track, err) {
    stats.failed += 1;
    if (!stats.firstError) stats.firstError = err?.message || String(err);
    const artist = getTrackArtists(track);
    const title = getTrackTitle(track);
    (stats.failedTitles ||= []).push(artist ? `${artist} - ${title}` : title);
    console.error(`Failed to download track ${title}:`, err);
}

export function describeFailedTracks(titles, limit = 3) {
    if (!titles?.length) return '';
    const shown = titles.slice(0, limit).join(', ');
    const rest = titles.length - limit;
    return rest > 0 ? `${shown} and ${rest} More` : shown;
}

export async function* downloadTracksInOrder(
    tracks,
    { api, quality, signal, notification, onProgress, concurrency = BULK_CONCURRENCY }
) {
    const jobs = new Array(tracks.length);
    const fractions = new Map();
    let started = 0;
    let running = 0;
    let consumed = 0;
    let finished = 0;
    let bytes = 0;
    const received = new Map();
    const samples = [];

    const speed = () => {
        const now = performance.now();
        samples.push([now, bytes]);
        while (samples.length > 2 && now - samples[0][0] > SPEED_WINDOW_MS) samples.shift();
        const [t0, b0] = samples[0];
        return now - t0 > 250 ? ((bytes - b0) * 1000) / (now - t0) : 0;
    };

    const report = () => {
        let partial = 0;
        for (const f of fractions.values()) partial += f;
        bulkSpeeds.set(notification, running ? speed() : 0);
        onProgress?.(finished + partial);
    };
    const ticker = setInterval(report, 1000);

    const run = (i) => {
        const track = tracks[i];
        const row = addTrackProgressRow(notification, getTrackTitle(track));
        fractions.set(i, 0);
        running += 1;
        return downloadTrackBlob(track, quality, api, signal, (p) => {
            if (p instanceof DownloadProgress && p.receivedBytes) {
                const prev = received.get(i) || 0;
                if (p.receivedBytes > prev) {
                    bytes += p.receivedBytes - prev;
                    received.set(i, p.receivedBytes);
                }
            }
            const fraction = trackProgressFraction(p, fractions.get(i));
            fractions.set(i, fraction);
            setTrackProgressRow(row, fraction, p);
            report();
        })
            .then(
                (result) => ({ ok: true, ...result }),
                (error) => ({ ok: false, error })
            )
            .finally(() => {
                running -= 1;
                finished += 1;
                fractions.delete(i);
                received.delete(i);
                row.remove();
                report();
                pump();
            });
    };

    const pump = () => {
        while (
            !signal.aborted &&
            started < tracks.length &&
            running < concurrency &&
            started < consumed + concurrency * 2
        ) {
            jobs[started] = run(started);
            started += 1;
        }
    };

    try {
        report();
        for (let i = 0; i < tracks.length; i++) {
            if (signal.aborted) break;
            consumed = i;
            pump();
            const result = await jobs[i];
            jobs[i] = null;
            if (!result.ok && (result.error?.name === 'AbortError' || signal.aborted)) throw result.error;
            yield { index: i, track: tracks[i], ...result };
        }
    } finally {
        clearInterval(ticker);
        bulkSpeeds.delete(notification);
        notification.querySelectorAll('.download-track').forEach((row) => row.remove());
    }
}

export async function* downloadTracksWithRetry(tracks, options) {
    const failed = [];
    for await (const result of downloadTracksInOrder(tracks, options)) {
        if (result.ok) yield result;
        else failed.push(result);
    }
    if (!failed.length) return;
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const base = tracks.length - failed.length;
    const retry = downloadTracksInOrder(
        failed.map((r) => r.track),
        {
            ...options,
            concurrency: RETRY_CONCURRENCY,
            onProgress: options.onProgress ? (done) => options.onProgress(base + done) : undefined,
        }
    );
    for await (const result of retry) {
        const first = failed[result.index];
        yield result.ok ? { ...result, index: first.index } : { ...first, error: result.error ?? first.error };
    }
}

async function createDiscLayoutContext(tracks, api) {
    if (!playlistSettings.shouldSeparateDiscsInZip()) {
        return { separateByDisc: false, resolveDiscNumber: () => 1 };
    }

    const { totalDiscs, resolvedDiscNumbers } = await computeDiscInfo(tracks, api);
    if (totalDiscs > 1 || new Set(resolvedDiscNumbers.filter(Boolean)).size > 1) {
        return {
            separateByDisc: true,
            resolveDiscNumber: (index) => resolvedDiscNumbers[index] || 1,
        };
    }

    return { separateByDisc: false, resolveDiscNumber: () => 1 };
}

async function computeDiscInfo(tracks, api = null) {
    // First pass: collect explicit disc numbers from the raw track objects.
    const explicitDiscNumbers = tracks.map((track) => getTrackDiscNumber(track));
    const explicitDistinct = new Set(explicitDiscNumbers.filter(Boolean));

    let resolvedDiscNumbers = explicitDiscNumbers;

    // Some providers omit disc fields in the album payload. When we can't
    // distinguish discs from the raw data and an API instance is provided,
    // hydrate missing disc numbers via full-track metadata (mirrors the logic
    // in createDiscLayoutContext).
    if (explicitDistinct.size <= 1 && api) {
        const hydratedDiscNumbers = await Promise.all(
            tracks.map(async (track, index) => {
                if (explicitDiscNumbers[index]) return explicitDiscNumbers[index];
                try {
                    const fullTrack = await api.getTrackMetadata(track.id);
                    return getTrackDiscNumber(fullTrack);
                } catch {
                    return null;
                }
            })
        );
        const hydratedDistinct = new Set(hydratedDiscNumbers.filter(Boolean));
        if (hydratedDistinct.size > 1) {
            resolvedDiscNumbers = hydratedDiscNumbers;
        }
    }

    const tracksPerDisc = new Map();
    let maxDiscNumber = 0;
    for (let i = 0; i < tracks.length; i++) {
        const discNumber = resolvedDiscNumbers[i] || 1;
        tracksPerDisc.set(discNumber, (tracksPerDisc.get(discNumber) || 0) + 1);
        if (discNumber > maxDiscNumber) {
            maxDiscNumber = discNumber;
        }
    }

    return { totalDiscs: maxDiscNumber || 1, tracksPerDisc, resolvedDiscNumbers };
}

async function annotateTracksWithDiscInfo(tracks, api = null) {
    const { totalDiscs, tracksPerDisc, resolvedDiscNumbers } = await computeDiscInfo(tracks, api);
    return tracks.map((track, index) => {
        const discNumber = resolvedDiscNumbers[index] || 1;
        return {
            ...track,
            album: {
                ...(track.album || {}),
                totalDiscs,
                numberOfTracksOnDisc: tracksPerDisc.get(discNumber),
            },
        };
    });
}

function getDiscFolderName(discNumber) {
    return `Disc ${discNumber}`;
}

function buildZipTrackPath(rootFolder, filename, separateByDisc, discNumber = 1) {
    if (!separateByDisc) return `${rootFolder}/${filename}`;
    return `${rootFolder}/${getDiscFolderName(discNumber)}/${filename}`;
}

function friendlyEnrichError(error) {
    const msg = String(error?.message || error || '');
    if (msg.includes('Could not resolve audio stream')) return 'No Audio Stream Is Available for This Track';
    if (msg.includes('status 404')) return 'This Track Was Not Found';
    if (msg.includes('status 422')) return 'This Track Cannot Be Downloaded';
    return msg || 'The Track Could Not Be Prepared for Download';
}

function downloadCoverUrl(api, track) {
    const url = api.getCoverUrl(track.album?.cover);
    return (url === COVER_PLACEHOLDER && knownCover(coverQuery(track))) || url;
}

/** Builds the body shared by single and bulk download notices. */
function downloadNoticeHTML({ title, subtitle, coverUrl = '', coverAttr = '' }) {
    return `
        <div class="media-row">
            ${coverUrl ? `<img crossorigin="anonymous" referrerpolicy="no-referrer" src="${coverUrl}"${coverAttr} class="media-row-image" alt="">` : ''}
            <div class="media-row-text">
                <div class="media-row-title">${title}</div>
                <div class="media-row-subtitle">${subtitle}</div>
            </div>
            <button type="button" class="btn-icon download-cancel" aria-label="Cancel Download">${SVG_CLOSE(18)}</button>
        </div>
        <div class="download-progress-bar"><div class="download-progress-fill"></div></div>
        <div class="download-status" role="status">Starting…</div>
        <div class="download-tracks"></div>
    `;
}

/** Colours a notice by outcome. `state` is `success`, `warning`, `error`, or empty while it runs. */
function setDownloadState(noticeEl, state, message) {
    noticeEl.dataset.state = state;
    noticeEl.querySelector('.download-status').textContent = message;
    if (state !== 'error') noticeEl.querySelector('.download-progress-fill').style.width = '100%';
}

function dismissDownloadNotice(noticeEl, delay, onRemoved) {
    setTimeout(() => {
        noticeEl.classList.add('is-leaving');
        setTimeout(() => {
            noticeEl.remove();
            onRemoved?.();
            cleanupNotificationContainerIfEmpty();
        }, 300);
    }, delay);
}

function addDownloadTask(trackId, track, _filename, api, abortController) {
    const container = ensureNotificationContainer();

    const taskEl = document.createElement('div');
    taskEl.className = 'download-task';
    taskEl.dataset.trackId = trackId;
    const trackTitle = escapeHtml(getTrackTitle(track));
    const trackArtists = escapeHtml(getTrackArtists(track));
    const coverUrl = escapeHtml(downloadCoverUrl(api, track));
    taskEl.innerHTML = downloadNoticeHTML({
        title: trackTitle,
        subtitle: trackArtists,
        coverUrl,
        coverAttr: coverQueryAttr(track),
    });

    container.appendChild(taskEl);

    downloadTasks.set(trackId, { taskEl, abortController });

    taskEl.querySelector('.download-cancel').addEventListener('click', () => {
        abortController.abort();
        removeDownloadTask(trackId);
    });

    return { taskEl, abortController };
}

function updateDownloadProgress(trackId, progress) {
    const task = downloadTasks.get(trackId);
    if (!task) return;

    const { taskEl } = task;
    const progressFill = taskEl.querySelector('.download-progress-fill');
    const statusEl = taskEl.querySelector('.download-status');

    const showBytes = (done, total) => {
        const percent = Math.round((done / total) * 100);
        const toMegabytes = (bytes) => (bytes / (1024 * 1024)).toFixed(1);
        const size = progress.totalBytes ? ` of ${toMegabytes(progress.totalBytes)} MB` : '';
        progressFill.style.width = `${percent}%`;
        statusEl.textContent = `Downloading: ${toMegabytes(progress.receivedBytes || 0)} MB${size} (${percent}%)`;
    };

    if (progress instanceof DownloadProgress && progress.receivedBytes && progress.totalBytes) {
        showBytes(progress.receivedBytes, progress.totalBytes);
    } else if (progress instanceof SegmentedDownloadProgress && progress.currentSegment && progress.totalSegments) {
        showBytes(progress.currentSegment, progress.totalSegments);
    } else if (progress instanceof FfmpegProgress && progress.stage == 'encoding') {
        const percent = progress.progress ? Math.round(progress.progress) : 0;
        progressFill.style.width = `${percent}%`;
        statusEl.textContent = `Converting: ${percent}%`;
    } else if (progress instanceof ProgressMessage || progress.message) {
        if (progress instanceof FfmpegProgress && (progress.stage == 'parsing' || progress.stage == 'stdout')) {
            return;
        }

        progressFill.style.width = '100%';
        statusEl.textContent = progress.message;
    }
}

function completeDownloadTask(trackId, success = true, message = null) {
    const task = downloadTasks.get(trackId);
    if (!task) return;

    setDownloadState(
        task.taskEl,
        success ? 'success' : 'error',
        success ? 'Downloaded' : message || 'Download Failed. Try Again.'
    );
    const cancelBtn = task.taskEl.querySelector('.download-cancel');
    if (cancelBtn) cancelBtn.setAttribute('aria-label', 'Dismiss');
    if (success) {
        removeDownloadTask(trackId, 3000);
    } else {
        downloadTasks.delete(trackId);
    }
}

function removeDownloadTask(trackId, delay = 0) {
    const task = downloadTasks.get(trackId);
    if (task) dismissDownloadNotice(task.taskEl, delay, () => downloadTasks.delete(trackId));
}

function removeBulkDownloadTask(notifEl, delay = 0) {
    if (bulkDownloadTasks.has(notifEl)) {
        dismissDownloadNotice(notifEl, delay, () => bulkDownloadTasks.delete(notifEl));
    }
}

async function downloadTrackBlob(track, quality, api, signal = null, onProgress = null) {
    const blob = await api.downloadTrack(track.id, quality, undefined, {
        track,
        signal,
        onProgress,
        triggerDownload: false,
    });

    // Detect actual format from blob signature BEFORE adding metadata
    const extension = await getExtensionFromBlob(blob);

    return { blob, extension };
}

async function bulkDownload({
    tracks,
    folderName,
    api,
    quality,
    lyricsManager,
    notification,
    writer,
    coverBlob = null,
    type = 'playlist',
    metadata = null,
}) {
    const { abortController } = bulkDownloadTasks.get(notification);
    const signal = abortController.signal;
    const stats = { failed: 0, total: tracks.length, firstError: null, failedTitles: [] };

    async function* yieldFiles() {
        // Add cover if available and enabled
        if (coverBlob && playlistSettings.shouldIncludeCover()) {
            yield { name: `${folderName}/cover.jpg`, lastModified: new Date(), input: coverBlob };
        }

        const useRelativePaths = playlistSettings.shouldUseRelativePaths();
        const discLayout = await createDiscLayoutContext(tracks, api);
        const separateByDisc = discLayout.separateByDisc;

        // Download tracks in parallel, yielding each in order and collecting actual paths for playlist generation
        const trackPaths = new Array(tracks.length).fill(null);
        for await (const result of downloadTracksWithRetry(tracks, {
            api,
            quality,
            signal,
            notification,
            onProgress: (done) => updateBulkDownloadProgress(notification, done, tracks.length, stats.failed),
        })) {
            const { index: i, track } = result;
            if (!result.ok) {
                recordTrackFailure(stats, track, result.error);
                updateBulkDownloadProgress(notification, tracks.length, tracks.length, stats.failed);
                continue;
            }

            // Playlists/queues/liked lists mix tracks from many albums, so use
            // the list sequence; albums/discographies keep album numbers.
            const sequenceNumber = type === 'playlist' || type === 'queue' || type === 'liked' ? i + 1 : null;
            const filename = buildTrackFilename(track, quality, result.extension, sequenceNumber);
            const discNumber = discLayout.resolveDiscNumber(i);
            const discPath = separateByDisc ? `${getDiscFolderName(discNumber)}/${filename}` : filename;

            trackPaths[i] = discPath;

            yield {
                name: buildZipTrackPath(folderName, filename, separateByDisc, discNumber),
                lastModified: new Date(),
                input: result.blob,
            };

            yield* lyricsEntries(track, filename, lyricsManager, (name) =>
                buildZipTrackPath(folderName, name, separateByDisc, discNumber)
            );
        }

        if (playlistSettings.shouldGenerateNFO()) {
            const nfoContent = generateNFO(metadata || { title: folderName }, tracks, type);
            yield {
                name: `${folderName}/${sanitizeForFilename(folderName)}.nfo`,
                lastModified: new Date(),
                input: nfoContent,
            };
        }

        if (playlistSettings.shouldGenerateJSON()) {
            const jsonContent = generateJSON(metadata || { title: folderName }, tracks, type);
            yield {
                name: `${folderName}/${sanitizeForFilename(folderName)}.json`,
                lastModified: new Date(),
                input: jsonContent,
            };
        }

        // For albums, generate CUE file (one per disc if multi-disc)
        if (type === 'album' && playlistSettings.shouldGenerateCUE()) {
            const tracksByVolume = tracks.reduce((acc, track, index) => {
                const discNumber = String(getTrackDiscNumber(track) || 1);
                if (!acc[discNumber]) acc[discNumber] = [];
                acc[discNumber].push({ ...track, trackPath: trackPaths[index] });
                return acc;
            }, {});

            const multiDisc = Object.keys(tracksByVolume).length > 1;

            for (const [volumeNumber, volumeTracks] of Object.entries(tracksByVolume)) {
                const volumeTrackPaths = volumeTracks.map((track) => track.trackPath);
                const cueContent = generateCUE(
                    metadata,
                    volumeTracks,
                    sanitizeForFilename(folderName),
                    volumeTrackPaths
                );
                yield {
                    name: `${folderName}/${sanitizeForFilename(folderName)}${multiDisc ? ` - Disc ${volumeNumber}` : ''}.cue`,
                    lastModified: new Date(),
                    input: cueContent,
                };
            }
        }

        // Generate m3u/m3u8 last, using actual track paths collected during download
        if (playlistSettings.shouldGenerateM3U()) {
            const m3uContent = generateM3U(
                metadata || { title: folderName },
                tracks,
                useRelativePaths,
                null,
                'flac',
                trackPaths
            );
            yield {
                name: `${folderName}/${sanitizeForFilename(folderName)}.m3u`,
                lastModified: new Date(),
                input: m3uContent,
            };
        }

        if (playlistSettings.shouldGenerateM3U8()) {
            const m3u8Content = generateM3U8(
                metadata || { title: folderName },
                tracks,
                useRelativePaths,
                null,
                'flac',
                trackPaths
            );
            yield {
                name: `${folderName}/${sanitizeForFilename(folderName)}.m3u8`,
                lastModified: new Date(),
                input: m3u8Content,
            };
        }
    }

    await writer.write(yieldFiles());
    return stats;
}

/**
 * Returns a writer that can be used to save a single-track download directly
 * to the configured folder (Local Media Folder or saved Folder Picker handle),
 * or `null` if the feature is not active / no folder is configured.
 *
 * In contrast to {@link createBulkWriter}, this never prompts the user - it
 * only succeeds when the folder is already known.
 */
async function createSingleTrackFolderWriter() {
    if (!modernSettings.downloadSinglesToFolder) return null;

    const method = modernSettings.bulkDownloadMethod;
    const hasFolderPicker = 'showDirectoryPicker' in window && !isFileSystemWriteBroken();

    if (method === BulkDownloadMethod.LocalMedia) {
        const localHandle = await db.getSetting('local_folder_handle');
        if (hasFolderPicker && localHandle && typeof localHandle.requestPermission === 'function') {
            try {
                const permission = await localHandle.requestPermission({ mode: 'readwrite' });
                if (permission === 'granted') return FolderPickerWriter.fromHandle(localHandle);
            } catch {
                // no permission
            }
        }
        return null;
    }

    if (method === BulkDownloadMethod.Folder && hasFolderPicker) {
        const rememberFolder = modernSettings.rememberBulkDownloadFolder;
        const savedHandle = rememberFolder ? await db.getSetting('bulk_download_folder_handle') : null;
        // Try to reuse the saved handle silently first.
        if (savedHandle && typeof savedHandle.requestPermission === 'function') {
            try {
                const permission = await savedHandle.requestPermission({ mode: 'readwrite' });
                if (permission === 'granted') return FolderPickerWriter.fromHandle(savedHandle);
            } catch {
                // fall through to picker
            }
        }
        // No usable saved handle - open the picker so the user can choose a folder.
        try {
            const writer = await FolderPickerWriter.create();
            if (rememberFolder) {
                await db.saveSetting('bulk_download_folder_handle', writer.getDirHandle());
            }
            return writer;
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') {
                // User cancelled the picker - return null so we fall back to the
                // normal browser download instead of erroring out.
                return null;
            }
            return null;
        }
    }

    return null;
}

/**
 * Returns the appropriate bulk download writer for the current settings and environment,
 * or null when individual sequential downloads should be used.
 */
async function createBulkWriter(folderName) {
    const writer = await createPreferredBulkWriter(folderName);
    const fallback = () => new ZipBlobWriter(`${folderName}.zip`);
    if (writer instanceof FolderPickerWriter) return new FallbackWriter(writer, fallback, true);
    if (writer instanceof ZipStreamWriter) return new FallbackWriter(writer, fallback, false);
    return writer;
}

async function createPreferredBulkWriter(folderName) {
    const method = modernSettings.bulkDownloadMethod;
    const forceZipBlob = modernSettings.forceZipBlob;
    const fsBroken = isFileSystemWriteBroken();
    const hasFileSystemAccess =
        !fsBroken &&
        'showSaveFilePicker' in window &&
        typeof FileSystemFileHandle !== 'undefined' &&
        'createWritable' in FileSystemFileHandle.prototype;
    const hasFolderPicker = !fsBroken && 'showDirectoryPicker' in window;

    // ── Local Media Folder method ────────────────────────────────────────────
    if (method === BulkDownloadMethod.LocalMedia) {
        const localHandle = await db.getSetting('local_folder_handle');
        if (hasFolderPicker) {
            // Browser mode: try to reuse the stored handle with write permission
            if (localHandle && typeof localHandle.requestPermission === 'function') {
                try {
                    const permission = await localHandle.requestPermission({ mode: 'readwrite' });
                    if (permission === 'granted') {
                        return FolderPickerWriter.fromHandle(localHandle);
                    }
                } catch {
                    // fall through to picker
                }
            }
            // No usable handle - prompt and persist
            try {
                const writer = await FolderPickerWriter.create();
                await db.saveSetting('local_folder_handle', writer.getDirHandle());
                return writer;
            } catch (error) {
                if (error instanceof DOMException && error.name === 'AbortError') {
                    throw error;
                }
                return null;
            }
        }
        // Browser without File System Access API - fall through to ZIP
    }

    // ── Folder Picker method ─────────────────────────────────────────────────
    if (method === BulkDownloadMethod.Folder && hasFolderPicker) {
        const rememberFolder = modernSettings.rememberBulkDownloadFolder;
        const savedHandle = rememberFolder ? await db.getSetting('bulk_download_folder_handle') : null;
        try {
            const writer = await FolderPickerWriter.create(savedHandle);
            if (rememberFolder) {
                await db.saveSetting('bulk_download_folder_handle', writer.getDirHandle());
            } else {
                await db.saveSetting('bulk_download_folder_handle', null);
            }

            return writer;
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') {
                throw error;
            }
            return null;
        }
    }

    if (method === BulkDownloadMethod.Individual) {
        return SequentialFileWriter;
    }
    // method === 'zip' (or folder picker unavailable as fallback)
    if (!forceZipBlob && hasFileSystemAccess) {
        return new ZipStreamWriter(`${folderName}.zip`);
    }
    return new ZipBlobWriter(`${folderName}.zip`);
}

async function startBulkDownload({
    tracks,
    folderName = '',
    api,
    quality,
    lyricsManager = LyricsManager.instance,
    type,
    name,
    coverBlob = null,
    metadata = null,
    single = false,
}) {
    const notification = createBulkDownloadNotification(type, name, tracks.length);

    try {
        const writer = single ? await createSingleTrackFolderWriter() : await createBulkWriter(folderName);

        let stats = null;
        if (writer) {
            stats = await bulkDownload({
                tracks,
                folderName,
                api,
                quality,
                lyricsManager,
                notification,
                writer,
                coverBlob,
                type,
                metadata,
            });
        }

        completeBulkDownload(notification, true, null, {
            failedTracks: stats?.failed || 0,
            totalTracks: stats?.total || 0,
            firstError: stats?.firstError,
            failedTitles: stats?.failedTitles,
        });

        // If the download went to the local media folder, refresh the local library.
        if (modernSettings.bulkDownloadMethod === BulkDownloadMethod.LocalMedia) {
            window.refreshLocalMediaFolder?.();
        }
    } catch (error) {
        if (error?.name === 'AbortError') {
            removeBulkDownloadTask(notification);
            return;
        }
        console.error('Bulk download failed:', error);
        completeBulkDownload(notification, false, error?.message);
    }
}

export async function downloadTracks(tracks, api, quality, _lyricsManager = null) {
    const folderName = `Queue - ${new Date().toISOString().slice(0, 10)}`;
    await startBulkDownload({
        tracks,
        folderName,
        quality,
        type: 'queue',
        name: 'Queue',
        metadata: {
            title: 'Queue',
        },
        api,
    });
}

export async function downloadAlbum(album, tracks, api, quality, _lyricsManager = null) {
    const releaseDateStr =
        album.releaseDate || (tracks[0]?.streamStartDate ? tracks[0].streamStartDate.split('T')[0] : '');
    const releaseDate = releaseDateStr ? new Date(releaseDateStr) : null;
    const year = releaseDate && !isNaN(releaseDate.getTime()) ? releaseDate.getFullYear() : '';

    const folderName = formatPathTemplate(modernSettings.folderTemplate, {
        albumTitle: album.title,
        albumArtist: album.artist?.name,
        year: year,
    });

    const coverBlob = await getCoverBlob(api, album.cover || album.album?.cover || album.coverId);
    await startBulkDownload({
        tracks: await annotateTracksWithDiscInfo(tracks, api),
        folderName,
        quality,
        type: 'album',
        name: album.title,
        coverBlob,
        metadata: album,
        api,
    });
}

export async function downloadPlaylist(playlist, tracks, api, quality, _lyricsManager = null) {
    const folderName = formatPathTemplate(modernSettings.folderTemplate, {
        albumTitle: playlist.title,
        albumArtist: 'Playlist',
        year: new Date().getFullYear(),
    });

    const representativeTrack = tracks.find((t) => t.album?.cover);
    const coverBlob = await getCoverBlob(api, representativeTrack?.album?.cover);
    await startBulkDownload({
        tracks,
        folderName,
        quality,
        type: 'playlist',
        name: playlist.title,
        coverBlob,
        metadata: playlist,
        api,
    });
}

export async function downloadDiscography(artist, selectedReleases, api, quality, lyricsManager = null) {
    const rootFolder = `${sanitizeForFilename(artist.name)} discography`;
    const notification = createBulkDownloadNotification('discography', artist.name, selectedReleases.length);
    const { abortController } = bulkDownloadTasks.get(notification);
    const signal = abortController.signal;
    const stats = { failed: 0, total: 0, firstError: null, failedTitles: [] };

    // Different versions of the same album (standard/deluxe) otherwise produce
    // identical folder paths and entry names. Disambiguate folders per
    // release and skip exact-duplicate entries (e.g. repeated cover.jpg).
    const seenFolders = new Set();
    const seenEntries = new Set();
    async function* dedupeEntries(generator) {
        for await (const entry of generator) {
            if (seenEntries.has(entry.name)) continue;
            seenEntries.add(entry.name);
            yield entry;
        }
    }

    async function* yieldDiscography() {
        for (let albumIndex = 0; albumIndex < selectedReleases.length; albumIndex++) {
            if (signal.aborted) break;
            const album = selectedReleases[albumIndex];
            updateBulkDownloadProgress(notification, albumIndex, selectedReleases.length, stats.failed, 'Releases');

            try {
                const { album: fullAlbum, tracks: rawTracks } = await api.getAlbum(album.id);
                const tracks = await annotateTracksWithDiscInfo(rawTracks, api);
                const coverBlob = await getCoverBlob(api, fullAlbum.cover || album.cover);
                const releaseDateStr =
                    fullAlbum.releaseDate ||
                    (tracks[0]?.streamStartDate ? tracks[0].streamStartDate.split('T')[0] : '');
                const releaseDate = releaseDateStr ? new Date(releaseDateStr) : null;
                const year = releaseDate && !isNaN(releaseDate.getTime()) ? releaseDate.getFullYear() : '';

                const albumFolder = formatPathTemplate(modernSettings.folderTemplate, {
                    albumTitle: fullAlbum.title,
                    albumArtist: fullAlbum.artist?.name,
                    year: year,
                });

                let fullFolderPath = `${rootFolder}/${albumFolder}`;
                const versionSuffix = fullAlbum.version || String(fullAlbum.id ?? album.id ?? '');
                if (seenFolders.has(fullFolderPath) && versionSuffix) {
                    fullFolderPath = `${fullFolderPath} [${sanitizeForFilename(versionSuffix)}]`;
                }
                seenFolders.add(fullFolderPath);
                if (coverBlob && playlistSettings.shouldIncludeCover())
                    yield { name: `${fullFolderPath}/cover.jpg`, lastModified: new Date(), input: coverBlob };

                // Generate playlist files for each album
                const useRelativePaths = playlistSettings.shouldUseRelativePaths();
                const discLayout = await createDiscLayoutContext(tracks, api);
                const separateByDisc = discLayout.separateByDisc;

                // Download tracks in parallel, yielding each in order and collecting actual paths for playlist generation
                const trackPaths = new Array(tracks.length).fill(null);
                stats.total += tracks.length;
                for await (const result of downloadTracksWithRetry(tracks, {
                    api,
                    quality,
                    signal,
                    notification,
                    onProgress: (done) =>
                        updateBulkDownloadProgress(
                            notification,
                            albumIndex + (tracks.length ? done / tracks.length : 1),
                            selectedReleases.length,
                            stats.failed,
                            'Releases'
                        ),
                })) {
                    const { index: i, track } = result;
                    if (!result.ok) {
                        recordTrackFailure(stats, track, result.error);
                        continue;
                    }
                    const filename = buildTrackFilename(track, quality, result.extension);
                    const discNumber = discLayout.resolveDiscNumber(i);
                    trackPaths[i] = separateByDisc ? `${getDiscFolderName(discNumber)}/${filename}` : filename;

                    yield {
                        name: buildZipTrackPath(fullFolderPath, filename, separateByDisc, discNumber),
                        lastModified: new Date(),
                        input: result.blob,
                    };

                    yield* lyricsEntries(track, filename, lyricsManager, (name) =>
                        buildZipTrackPath(fullFolderPath, name, separateByDisc, discNumber)
                    );
                }

                if (playlistSettings.shouldGenerateNFO()) {
                    const nfoContent = generateNFO(fullAlbum, tracks, 'album');
                    yield {
                        name: `${fullFolderPath}/${sanitizeForFilename(fullAlbum.title)}.nfo`,
                        lastModified: new Date(),
                        input: nfoContent,
                    };
                }

                if (playlistSettings.shouldGenerateJSON()) {
                    const jsonContent = generateJSON(fullAlbum, tracks, 'album');
                    yield {
                        name: `${fullFolderPath}/${sanitizeForFilename(fullAlbum.title)}.json`,
                        lastModified: new Date(),
                        input: jsonContent,
                    };
                }

                if (playlistSettings.shouldGenerateCUE()) {
                    const cueContent = generateCUE(fullAlbum, tracks, sanitizeForFilename(fullAlbum.title), trackPaths);
                    yield {
                        name: `${fullFolderPath}/${sanitizeForFilename(fullAlbum.title)}.cue`,
                        lastModified: new Date(),
                        input: cueContent,
                    };
                }

                // Generate m3u/m3u8 last, using actual track paths collected during download
                if (playlistSettings.shouldGenerateM3U()) {
                    const m3uContent = generateM3U(fullAlbum, tracks, useRelativePaths, null, 'flac', trackPaths);
                    yield {
                        name: `${fullFolderPath}/${sanitizeForFilename(fullAlbum.title)}.m3u`,
                        lastModified: new Date(),
                        input: m3uContent,
                    };
                }

                if (playlistSettings.shouldGenerateM3U8()) {
                    const m3u8Content = generateM3U8(fullAlbum, tracks, useRelativePaths, null, 'flac', trackPaths);
                    yield {
                        name: `${fullFolderPath}/${sanitizeForFilename(fullAlbum.title)}.m3u8`,
                        lastModified: new Date(),
                        input: m3u8Content,
                    };
                }
            } catch (error) {
                if (error?.name === 'AbortError' || signal.aborted) throw error;
                console.error(`Failed to download album ${album.title}:`, error);
                if (!stats.firstError) stats.firstError = error?.message || String(error);
            }
        }
    }

    try {
        const writer = await createBulkWriter(rootFolder);

        if (writer) {
            await writer.write(dedupeEntries(yieldDiscography()));
        }

        completeBulkDownload(notification, true, null, {
            failedTracks: stats.failed,
            totalTracks: stats.total,
            firstError: stats.firstError,
            failedTitles: stats.failedTitles,
        });
    } catch (error) {
        if (error?.name === 'AbortError' || signal.aborted) {
            removeBulkDownloadTask(notification);
            return;
        }
        completeBulkDownload(notification, false, error?.message);
    }
}

function createBulkDownloadNotification(type, name, _totalItems) {
    const container = ensureNotificationContainer();

    const notifEl = document.createElement('div');
    notifEl.className = 'download-task bulk-download';
    notifEl.dataset.bulkType = type;
    notifEl.dataset.bulkName = name;

    const typeLabel = (() => {
        switch (type) {
            case 'album':
                return 'Album';
            case 'playlist':
                return 'Playlist';
            case 'liked':
                return 'Liked Songs';
            case 'queue':
                return 'Queue';
            case 'discography':
                return 'Discography';
            default:
                return '';
        }
    })();

    notifEl.innerHTML = downloadNoticeHTML({ title: `Downloading ${typeLabel}`, subtitle: escapeHtml(name) });

    container.appendChild(notifEl);

    const abortController = new AbortController();
    bulkDownloadTasks.set(notifEl, { abortController });

    notifEl.querySelector('.download-cancel').addEventListener('click', () => {
        abortController.abort();
        removeBulkDownloadTask(notifEl);
    });

    return notifEl;
}

/**
 *
 * @param {HTMLElement} notifEl
 * @param {number} current
 * @param {number} total
 * @param {string} currentItem
 * @param {FfmpegProgress | ProgressMessage | null} progress
 * @returns
 */
function updateBulkDownloadProgress(notifEl, current, total, failed = 0, unit = 'Tracks') {
    const progressFill = notifEl.querySelector('.download-progress-fill');
    const statusEl = notifEl.querySelector('.download-status');
    if (!progressFill || !statusEl) return;

    const percent = total > 0 ? Math.min(100, (current / total) * 100) : 0;
    progressFill.style.width = `${percent}%`;
    const rate = bulkSpeeds.get(notifEl);
    statusEl.textContent = `${Math.min(total, Math.floor(current))} of ${total} ${unit}${failed ? ` · ${failed} Failed` : ''}${rate ? ` · ${formatSpeed(rate)}` : ''}`;
    statusEl.style.color = failed ? 'var(--color-warning)' : '';
}

function trackProgressFraction(p, previous = 0) {
    let fraction = previous;
    if (p instanceof DownloadProgress && p.totalBytes && p.receivedBytes) {
        fraction = p.receivedBytes / p.totalBytes;
    } else if (p instanceof SegmentedDownloadProgress && p.currentSegment && p.totalSegments) {
        fraction = p.currentSegment / p.totalSegments;
    }
    return Math.min(fraction, 0.99);
}

function addTrackProgressRow(notifEl, title) {
    const row = document.createElement('div');
    row.className = 'download-track';
    row.innerHTML = `
        <div class="download-track-head">
            <span class="download-track-title">${escapeHtml(title)}</span>
            <span class="download-track-pct">0%</span>
        </div>
        <div class="download-track-bar"><div class="download-track-fill"></div></div>
    `;
    notifEl.querySelector('.download-tracks')?.appendChild(row);
    return row;
}

function setTrackProgressRow(row, fraction, p) {
    const pct = row.querySelector('.download-track-pct');
    const fill = row.querySelector('.download-track-fill');
    if (p instanceof FfmpegProgress) {
        if (p.stage === 'stdout' || p.stage === 'parsing') return;
        const value = p.progress || 0;
        fill.style.width = `${value}%`;
        pct.textContent = `Converting: ${Math.round(value)}%`;
        return;
    }
    fill.style.width = `${fraction * 100}%`;
    pct.textContent = `${Math.round(fraction * 100)}%`;
}

function completeBulkDownload(
    notifEl,
    success = true,
    message = null,
    { failedTracks = 0, totalTracks = 0, firstError = null, failedTitles = [] } = {}
) {
    const cancelBtn = notifEl.querySelector('.download-cancel');
    if (cancelBtn) cancelBtn.setAttribute('aria-label', 'Dismiss');
    if (success && failedTracks > 0) {
        const succeeded = Math.max(0, totalTracks - failedTracks);
        const names = describeFailedTracks(failedTitles);
        const detail = names ? `: ${names}` : firstError ? ` (${firstError})` : '';
        setDownloadState(
            notifEl,
            'warning',
            `Downloaded ${succeeded} of ${totalTracks}, ${failedTracks} Failed${detail}`
        );
        const statusEl = notifEl.querySelector('.download-status');
        if (statusEl) statusEl.title = failedTitles?.length ? failedTitles.join('\n') : firstError || '';
        bulkDownloadTasks.delete(notifEl);
    } else if (success) {
        setDownloadState(notifEl, 'success', 'Downloaded');
        removeBulkDownloadTask(notifEl, 3000);
    } else {
        setDownloadState(notifEl, 'error', message || 'Download Failed. Try Again.');
        bulkDownloadTasks.delete(notifEl);
    }
}

/**
 * Downloads a track with metadata and optionally lyrics.
 * @async
 * @param {Object} track - The track object to download
 * @param {string} quality - The desired audio quality for download
 * @param {MusicAPI | LosslessAPI} [api=MusicAPI.instance] - The API instance to use for downloading
 * @param {Object} [lyricsManager=null] - Optional manager for fetching and processing lyrics
 * @param {AbortController} [abortController=null] - Optional abort controller for cancelling the download
 * @returns {Promise<void>}
 * @throws {Error} If the download fails (except for AbortError)
 * @description
 * This function:
 * - Validates that a track is provided
 * - Prevents duplicate downloads of the same track
 * - Enriches track metadata via the API
 * - Downloads the audio blob with progress tracking
 * - Organizes the file into subfolders based on the folder template
 * - Optionally downloads and saves lyrics in LRC format
 * - Updates the local media folder cache if using LocalMedia download method
 * - Handles errors gracefully and updates download task status
 */
export async function downloadTrackWithMetadata(
    track,
    quality,
    api = MusicAPI.instance,
    lyricsManager = null,
    abortController = null
) {
    if (!track) {
        showNotification('No Track Is Currently Playing', 'info');
        return;
    }

    /** @type {LosslessAPI} */
    const catalogAPI = api.catalogAPI || api;

    const downloadKey = `track-${track.id}`;
    if (ongoingDownloads.has(downloadKey)) {
        showNotification('This Track Is Already Being Downloaded');
        return;
    }

    const controller = abortController || new AbortController();
    // Claim the operation before its first async lookup so rapid repeated clicks
    // cannot start multiple enrichments for the same track.
    ongoingDownloads.add(downloadKey);

    let enriched;
    try {
        enriched = await catalogAPI.enrichTrack(track, { downloadQuality: quality });
    } catch (error) {
        ongoingDownloads.delete(downloadKey);
        const title = track?.title || track?.name || 'this track';
        showNotification(`Couldn’t Download “${title}”: ${friendlyEnrichError(error)}`);
        return;
    }
    const { enrichedTrack } = enriched;
    const filename = buildTrackFilename(enrichedTrack, quality);

    try {
        // Resolve the folder writer before registering the download task so that
        // any permission prompt (requestPermission) shows before the UI task appears.
        const preferredWriter = await createSingleTrackFolderWriter();
        const folderWriter = preferredWriter
            ? new FallbackWriter(preferredWriter, () => SequentialFileWriter, true)
            : SequentialFileWriter;

        addDownloadTask(track.id, enrichedTrack, filename, api, controller);

        // Download the blob (metadata already applied inside downloadTrack)
        const blob = await api.downloadTrack(track.id, quality, filename, {
            signal: controller.signal,
            track: enrichedTrack,
            enriched,
            hedge: true,
            onProgress: (progress) => {
                updateDownloadProgress(track.id, progress);
            },
            triggerDownload: false,
        });

        const finalFilename = buildTrackFilename(enrichedTrack, quality, await getExtensionFromBlob(blob))
            .split('/')
            .pop();

        // Compute a subfolder path using the same template as bulk downloads so
        // the track lands in e.g. "Album Title - Artist/" instead of the folder root.
        const releaseDateStr =
            enrichedTrack.album?.releaseDate ||
            (enrichedTrack.streamStartDate ? enrichedTrack.streamStartDate.split('T')[0] : '');
        const releaseDate = releaseDateStr ? new Date(releaseDateStr) : null;
        const releaseYear = releaseDate && !isNaN(releaseDate.getTime()) ? releaseDate.getFullYear() : '';
        const subFolder = formatPathTemplate(modernSettings.folderTemplate, {
            albumTitle: enrichedTrack.album?.title,
            albumArtist: enrichedTrack.album?.artist?.name || enrichedTrack.artist?.name,
            year: releaseYear,
        });
        const entryName = subFolder ? `${subFolder}/${finalFilename}` : finalFilename;

        // Write to folder using IBulkDownloadWriter.write() via singleWriterEntry().
        await folderWriter.write(singleWriterEntry({ name: entryName, lastModified: new Date(), input: blob }));

        if (lyricsManager && lyricsSettings.shouldDownloadLyrics()) {
            try {
                const lyricsData = await lyricsManager.fetchLyrics(track.id, track);
                if (lyricsData) {
                    await folderWriter.write(
                        singleWriterEntry({
                            name: [...entryName.split('.').slice(0, -1), 'lrc'].join('.'),
                            lastModified: new Date(),
                            input: lyricsManager.getLRC(lyricsData, track),
                        })
                    );
                    const ttmlFile = lyricsManager.getTTML(lyricsData, track);
                    if (ttmlFile) {
                        await folderWriter.write(
                            singleWriterEntry({
                                name: [...entryName.split('.').slice(0, -1), 'ttml'].join('.'),
                                lastModified: new Date(),
                                input: ttmlFile,
                            })
                        );
                    }
                }
            } catch {
                console.log('Could not download lyrics for track');
            }
        }

        // If the target is the local media folder, do a cheap partial update:
        // pass the downloaded blob and base filename so only this one track's metadata
        // is read and inserted into localFilesCache instead of re-walking the whole folder.
        if (modernSettings.bulkDownloadMethod === BulkDownloadMethod.LocalMedia) {
            window.refreshLocalMediaFolder?.(blob, finalFilename);
        }

        completeDownloadTask(track.id, true);
    } catch (error) {
        if (error.name !== 'AbortError') {
            const errorMsg =
                error.message === RATE_LIMIT_ERROR_MESSAGE ? error.message : 'Download Failed. Please Try Again.';
            completeDownloadTask(track.id, false, errorMsg);
        }
    } finally {
        ongoingDownloads.delete(downloadKey);
    }
}

export async function downloadLikedTracks(tracks, api, quality, _lyricsManager = null) {
    const folderName = `Liked Tracks - ${new Date().toISOString().slice(0, 10)}`;
    await startBulkDownload({
        tracks,
        folderName,
        quality,
        type: 'liked',
        name: 'Liked Songs',
        api,
    });
}
