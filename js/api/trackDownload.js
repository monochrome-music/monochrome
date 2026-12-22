import { triggerDownload } from '../fileDownload.ts';
import { normalizeQualityToken } from '../audioQuality.js';
import { getCoverBlob } from '../coverImages.js';
import { RATE_LIMIT_ERROR_MESSAGE } from '../errorReport.js';
import { getExtensionFromBlob } from '../fileFormats.js';
import { getTrackDiscNumber, getTrackCoverId } from '../trackMetadata.js';
import { findNestedValue } from './streams.js';
import { isCustomFormat } from '../ffmpegFormats.ts';
import { fetchAlternate, fetchListen, listenStream, resolveCatalogId } from '../source-picker.js';
import { isSourceId, tracksStreamerAPI } from '../tracks-api.js';
import { ReplayGain, EnrichedAlbum, TrackAlbum, EnrichedTrack } from '../container-classes.js';
import { loadFfmpeg, ffmpeg, FfmpegError } from '../ffmpeg.js';
import { resolveDownloadTotalBytes } from '../downloadProgressUtils.js';
import { readBodyWithWatchdog } from '../download-stream.js';
import { readHedged } from '../download-hedge.js';
import { DownloadProgress } from '../progressEvents.js';
import { applyAudioPostProcessing } from '../download-utils.ts';

const DOWNLOAD_HEADERS_TIMEOUT_MS = 90000;
const DOWNLOAD_SOURCE_ROUNDS = 3;

/** Full track metadata and the file download. */
export const trackDownload = {
    async enrichTrack(input, { downloadQuality = 'LOSSLESS' }) {
        downloadQuality = normalizeQualityToken(downloadQuality) || downloadQuality;

        const id = input?.id || input;
        const inputTrack = typeof input === 'object' ? input : null;
        const metadataTrack = id && !isSourceId(id) ? await this.getTrackMetadata(id).catch(() => null) : null;
        const track = metadataTrack
            ? this.prepareTrack({ ...(inputTrack || {}), ...metadataTrack })
            : inputTrack?.isrc || inputTrack?.title
              ? inputTrack
              : await this.getTrackMetadata(id);
        const isVideo = track?.type?.toLowerCase().includes('video');
        const cleanQuality = isCustomFormat(downloadQuality) ? 'LOSSLESS' : downloadQuality;

        let lookup = null;
        let externalRgInfo = null;
        let externalStreamUrl = null;
        let externalStreamType = null;
        let externalProvider = null;
        let externalMimeType = null;
        let externalMediaMimeType = null;
        let externalSourceUrl = null;
        let pick = null;

        if (isVideo) {
            lookup = await this.getVideo(id);
        } else {
            let streamResult = null;
            try {
                const cid = await resolveCatalogId(id, track, tracksStreamerAPI, cleanQuality);
                if (cid) streamResult = listenStream(cid, cleanQuality, { track });
            } catch (error) {
                console.debug('source picker failed during download enrichment:', error);
            }

            if (!streamResult?.url) {
                try {
                    streamResult = await tracksStreamerAPI.resolveTrackStream(id, cleanQuality, { track });
                } catch (error) {
                    console.debug('apiv2 lookup failed during download enrichment:', error);
                }
            }

            if (!streamResult?.url) {
                const cleanId = String(id).replace(/^(?:tracks|mono):(?:track:)?/, '');
                streamResult = tracksStreamerAPI.getStreamUrl(cleanId, cleanQuality, { track });
            }

            if (streamResult?.url) {
                if (streamResult.listenId) pick = streamResult;
                externalStreamUrl = streamResult.url;
                externalRgInfo = streamResult.rgInfo;
                externalStreamType = streamResult.playbackType || 'direct';
                externalProvider = 'monochrome';
                externalMimeType = streamResult.mimeType || 'audio/flac';
                externalMediaMimeType = streamResult.mediaMimeType || externalMimeType;
                externalSourceUrl = streamResult.sourceUrl || externalStreamUrl;
                lookup = {
                    info: {
                        audioQuality: cleanQuality,
                        trackReplayGain: 0,
                        trackPeakAmplitude: 1,
                        albumReplayGain: 0,
                        albumPeakAmplitude: 1,
                    },
                };
            } else {
                throw new Error(`Could not resolve audio stream for track ID: ${id}`);
            }
        }

        const enrichedTrack = { ...this.prepareTrack(track) };
        if (externalRgInfo) {
            enrichedTrack.replayGain = new ReplayGain(externalRgInfo);
        } else if (lookup.info) {
            enrichedTrack.replayGain = new ReplayGain({
                trackReplayGain: lookup.info.trackReplayGain,
                trackPeakAmplitude: lookup.info.trackPeakAmplitude,
                albumReplayGain: lookup.info.albumReplayGain,
                albumPeakAmplitude: lookup.info.albumPeakAmplitude,
            });
        }

        if (
            track.album?.id &&
            !isSourceId(track.album.id) &&
            (track.album?.totalDiscs == null || track.album?.numberOfTracksOnDisc == null || !track.album?.cover)
        ) {
            try {
                const albumData = await this.getAlbum(track.album.id);
                enrichedTrack.album = new EnrichedAlbum({
                    ...albumData.album,
                    ...enrichedTrack.album,
                    // Preserve the full album's cover when the track's album cover is null/undefined,
                    // since some API responses omit or null-out cover in the track's album sub-object.
                    cover: enrichedTrack.album?.cover || albumData.album?.cover,
                });

                if (albumData.tracks?.length > 0) {
                    const discTrackCounts = new Map();
                    let maxDiscNumber = 0;
                    for (const t of albumData.tracks) {
                        const dn = getTrackDiscNumber(t);
                        discTrackCounts.set(dn, (discTrackCounts.get(dn) || 0) + 1);
                        if (dn > maxDiscNumber) maxDiscNumber = dn;
                    }
                    const totalDiscs = maxDiscNumber || 1;
                    const discNumber = getTrackDiscNumber(track);
                    enrichedTrack.album = new EnrichedAlbum({
                        ...(enrichedTrack.album || {}),

                        totalDiscs: track.album?.totalDiscs ?? totalDiscs,
                        numberOfTracksOnDisc: track.album?.numberOfTracksOnDisc ?? discTrackCounts.get(discNumber),
                    });
                }
            } catch (e) {
                console.warn('Failed to fetch album for disc info:', e);
            }
        }

        if (!(enrichedTrack.album instanceof EnrichedAlbum)) {
            enrichedTrack.album = new TrackAlbum(enrichedTrack.album);
        }

        const finalEnriched = new EnrichedTrack(enrichedTrack);
        const result = { lookup, enrichedTrack: finalEnriched, isVideo, downloadQuality: cleanQuality };
        if (pick) result.pick = pick;
        if (externalStreamUrl) {
            result.externalStreamUrl = externalStreamUrl;
            result.externalStreamType = externalStreamType;
            result.externalProvider = externalProvider;
            result.externalMimeType = externalMimeType;
            result.externalMediaMimeType = externalMediaMimeType;
            result.externalSourceUrl = externalSourceUrl;
        }
        if (externalProvider === 'legacy') {
            result.legacyStreamUrl = externalSourceUrl || externalStreamUrl;
        }
        return result;
    },

    /**
     * Downloads a track or video from the catalog in the specified quality.
     *
     * Fetches the direct stream, applies post-processing
     * for audio tracks, adds metadata, and optionally triggers a browser download.
     *
     * @async
     * @param {string} id - The track or video ID
     * @param {string} [quality='LOSSLESS'] - The desired audio quality ('LOSSLESS', 'HIGH' or 'LOW').
     *                                               Custom FFMPEG formats are transcoded from LOSSLESS.
     * @param {string} filename - The filename to save the downloaded content as
     * @param {Object} [options={}] - Additional download options
     * @param {Function} [options.onProgress] - Callback function for progress updates with signature:
     *                                          `(progressEvent) => void`
     * @param {Object} [options.track] - Track metadata object to attach to the audio file
     * @param {Object} [options.enriched] - A result from enrichTrack for this download operation
     * @param {AbortSignal} [options.signal] - AbortSignal to cancel the download
     * @param {boolean} [options.triggerDownload=true] - Whether to trigger browser download after completion
     *
     * @returns {Promise<Blob>} The downloaded content as a Blob object
     *
     * @throws {Error} If stream URL cannot be resolved, manifest is missing, or download fails
     * @throws {AbortError} If the download is aborted via the signal
     * @throws {FfmpegError} If audio transcoding fails
     */
    async downloadTrack(id, quality = 'LOSSLESS', filename, options = {}) {
        // Load ffmpeg in the background.
        loadFfmpeg().catch(console.error);
        const metadataModule = await import('../metadata.js');
        const { prefetchMetadataObjects, addMetadataToAudio } = metadataModule;

        const { onProgress, track: inputTrack } = options;

        let prefetchPromises = null;

        try {
            // Custom FFMPEG formats are not native catalog qualities; download LOSSLESS and transcode
            quality = normalizeQualityToken(quality) || quality;
            let downloadQuality = isCustomFormat(quality) ? 'LOSSLESS' : quality;

            const inputTrackObj = options.track || (typeof inputTrack === 'object' ? inputTrack : null);
            const legacyEnrichedInput = inputTrackObj?.enrichedTrack && inputTrackObj?.lookup ? inputTrackObj : null;
            const enriched =
                options.enriched ||
                legacyEnrichedInput ||
                (await this.enrichTrack(inputTrackObj || id, { downloadQuality }));
            const { lookup, enrichedTrack, isVideo } = enriched;

            let streamUrl = enriched.externalStreamUrl || null;
            const postProcessingQuality = lookup.info?.audioQuality ?? null;
            let blob;

            if (streamUrl) {
                const coverId = getTrackCoverId(enrichedTrack);
                prefetchPromises = {
                    coverFetch: coverId ? getCoverBlob(this, coverId).catch(() => null) : Promise.resolve(null),
                    lyricsFetch: Promise.resolve(null),
                };
            } else {
                prefetchPromises = prefetchMetadataObjects(enrichedTrack, this);
            }

            if (!streamUrl) {
                if (lookup.originalTrackUrl) {
                    streamUrl = lookup.originalTrackUrl;
                } else {
                    const manifest = isVideo
                        ? findNestedValue(lookup, 'manifest') || findNestedValue(lookup, 'Manifest')
                        : lookup.info?.manifest;

                    if (!manifest) {
                        throw new Error('Could not resolve manifest');
                    }

                    streamUrl = this.extractStreamUrlFromManifest(manifest);
                    if (!streamUrl) {
                        throw new Error('Could not resolve stream URL');
                    }
                }
            }

            {
                // Try HEAD first to get Content-Length when GET uses chunked encoding (fixes #278)
                let headContentLength = null;
                // Monochrome playback URLs may be single-use, so the download GET must be the first request.
                if (enriched.externalProvider !== 'monochrome') {
                    try {
                        const headResponse = await fetch(streamUrl, {
                            method: 'HEAD',
                            cache: 'no-store',
                            signal: options.signal
                                ? AbortSignal.any([options.signal, AbortSignal.timeout(10000)])
                                : AbortSignal.timeout(10000),
                        });
                        if (headResponse.ok) {
                            const cl = headResponse.headers.get('Content-Length');
                            if (cl) headContentLength = parseInt(cl, 10);
                        }
                    } catch (_) {
                        /* ignore HEAD failure; proceed with GET */
                    }
                }

                const pick = enriched.pick || null;
                const defaultMime = isVideo ? 'video/mp4' : 'audio/flac';
                const read = async (response, info = null) => {
                    const totalBytes = resolveDownloadTotalBytes(
                        response.headers.get('Content-Length'),
                        headContentLength
                    );
                    if (!response.body) {
                        onProgress?.(new DownloadProgress(0, undefined));
                        const whole = await response.blob();
                        onProgress?.(new DownloadProgress(whole.size, whole.size));
                        return whole;
                    }
                    if (info && options.hedge) {
                        const won = await readHedged(response, {
                            signal: options.signal,
                            totalBytes,
                            onProgress,
                            openAlternate: (signal) => fetchAlternate(info, { signal }),
                        });
                        if (won.response !== response) console.log('[download] switched to a faster source');
                        return new Blob(won.chunks, { type: won.response.headers.get('Content-Type') || defaultMime });
                    }
                    const chunks = await readBodyWithWatchdog(response.body, {
                        signal: options.signal,
                        totalBytes,
                        onProgress,
                    });
                    return new Blob(chunks, { type: response.headers.get('Content-Type') || defaultMime });
                };

                if (pick) {
                    let from = 0;
                    let failed = null;
                    let lastError = null;
                    for (let round = 0; round < DOWNLOAD_SOURCE_ROUNDS && !blob; round++) {
                        let response;
                        let info;
                        try {
                            ({ response, info } = await fetchListen(pick.listenId, downloadQuality, {
                                track: enrichedTrack,
                                signal: options.signal,
                                from,
                                failed,
                                timeoutMs: DOWNLOAD_HEADERS_TIMEOUT_MS,
                            }));
                        } catch (err) {
                            if (err?.name === 'AbortError' || !lastError) throw err;
                            throw lastError;
                        }
                        try {
                            blob = await read(response, info);
                        } catch (err) {
                            if (options.signal?.aborted) throw err;
                            console.warn(`[download] ${info.source || 'source'} failed mid-stream, trying next`, err);
                            lastError = err;
                            const alternateFailed = err?.failedLane === 'alternate';
                            failed = (alternateFailed ? err.alternateSource : info.source) || null;
                            if (!alternateFailed) from = info.attempt + 1;
                        }
                    }
                    if (!blob) throw lastError || new Error('Download failed');
                } else {
                    const response = await fetch(streamUrl, {
                        cache: 'no-store',
                        signal: options.signal,
                    });
                    if (!response.ok) throw new Error(`Fetch failed: ${response.status}`);
                    blob = await read(response);
                }
            }

            if (!isVideo) {
                blob = await applyAudioPostProcessing(blob, quality, onProgress, options.signal, postProcessingQuality);
            }

            // Add metadata if track information is provided
            if (enrichedTrack) {
                onProgress?.({
                    stage: 'processing',
                    message: 'Adding Metadata…',
                });

                onProgress?.(new DownloadProgress('Adding Metadata…'));
                try {
                    if (isVideo) {
                        blob = new File(
                            [
                                await ffmpeg(blob, {
                                    args: ['-c', 'copy'],
                                    outputName: 'output.mp4',
                                    outputMime: 'video/mp4',
                                    onProgress,
                                    signal: options.signal,
                                }),
                            ],
                            'output.mp4',
                            { type: 'video/mp4' }
                        );
                    }
                    blob = await addMetadataToAudio(blob, enrichedTrack, this, quality, prefetchPromises);
                } catch (err) {
                    console.error(err);
                }
            }

            if (options.triggerDownload ?? true) {
                // Detect actual format and fix filename extension if needed
                const detectedExtension = await getExtensionFromBlob(blob);
                let finalFilename = filename;

                // Replace extension if it doesn't match detected format
                const currentExtension = filename.split('.').pop()?.toLowerCase();
                if (currentExtension && currentExtension !== detectedExtension) {
                    finalFilename = filename.replace(/\.[^.]+$/, `.${detectedExtension}`);
                }

                triggerDownload(blob, finalFilename);
            }

            return blob;
        } catch (error) {
            if (error.name === 'AbortError') {
                throw error;
            }
            console.error('Download failed:', error);
            if (error instanceof FfmpegError || error.code === 'MP3_ENCODING_FAILED') {
                throw error;
            }
            if (error.message === RATE_LIMIT_ERROR_MESSAGE) {
                throw error;
            }
            throw new Error('Download failed. The stream may require a proxy.');
        }
    },
};
