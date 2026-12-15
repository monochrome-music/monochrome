import { getProxyUrl } from '../proxy-utils.js';
import { REPEAT_MODE } from '../utils.js';
import { contentBlockingSettings } from '../storage.js';
import { waveformGenerator } from '../waveform.js';
import { audioContextManager } from '../audio-context.js';

/** Preloading, gapless starts, and crossfades between tracks. */
export const playerTransitions = {
    preloadNextTracks() {
        this._pendingPreload = true;
    },

    async checkPreloadConditions() {
        if (!this._pendingPreload || !this.activeElement || this.activeElement.paused) return;

        const currentTime = this.activeElement.currentTime || 0;
        const duration = this.activeElement.duration || 0;
        const timeRemaining = duration - currentTime;

        // Waveform-aware crossfades may need to preroll the next track through
        // a long quiet intro before the audible three-second overlap.
        const shouldPreload = duration > 0 && timeRemaining <= 45;

        if (shouldPreload) {
            this._pendingPreload = false;
            void this._executePreloadNextTracks().catch(console.error);
        }
    },

    async _executePreloadNextTracks() {
        if (this.preloadAbortController) {
            this.preloadAbortController.abort();
        }

        this.preloadAbortController = new AbortController();
        const currentQueue = this.shuffleActive ? this.shuffledQueue : this.queue;
        const tracksToPreload = [];

        // Only preload the next 1 song to prevent data waste
        for (let i = 1; i <= 1; i++) {
            const nextIndex = this.currentQueueIndex + i;
            if (nextIndex < currentQueue.length) {
                tracksToPreload.push({ track: currentQueue[nextIndex], index: nextIndex });
            }
        }

        for (const { track } of tracksToPreload) {
            if (this.preloadCache.has(track.id)) continue;
            const isTracker = track.isTracker || (track.id && String(track.id).startsWith('tracker-'));
            const isPodcast = track.isPodcast || (track.id && String(track.id).startsWith('podcast_'));
            if (track.isLocal || isTracker || isPodcast || (track.audioUrl && !track.isLocal)) continue;
            try {
                const streamInfo =
                    track.type == 'video'
                        ? await this.api.getVideoStreamUrl(track.id)
                        : await this.api.getStreamUrl(track.id, this.quality, { track });

                if (this.preloadAbortController.signal.aborted) break;

                const crossfadeStreamInfo = this.getCrossfadeStreamInfo(streamInfo);
                await this.prepareCrossfadeWaveform(track, crossfadeStreamInfo);
                this.preloadCache.set(track.id, crossfadeStreamInfo);
                const streamUrl = crossfadeStreamInfo.url;

                if (!this.canCrossfadeStream(track, crossfadeStreamInfo)) continue;

                // Prime the actual handoff element. A throwaway Audio would consume a
                // signed URL and then force the transition to request the same stream again.
                if (!streamUrl.startsWith('blob:')) {
                    const preloader = this.audioElements.find((element) => element !== this.activeElement);
                    if (preloader) {
                        preloader.pause();
                        preloader.removeAttribute('src');
                        preloader.load();
                        preloader.preload = 'auto';
                        preloader.src = getProxyUrl(streamUrl);
                        preloader.load();
                        crossfadeStreamInfo.preloader = preloader;
                        crossfadeStreamInfo.preloadedUrl = preloader.src;
                    }
                }
            } catch (error) {
                if (error.name !== 'AbortError') {
                    // console.debug('Failed to get stream URL for preload:', trackTitle);
                }
            }
        }
    },

    async discardCachedPreload(trackId, expectedStreamInfo = null) {
        const cachedStreamInfo = this.preloadCache.get(trackId);
        if (!cachedStreamInfo || (expectedStreamInfo && cachedStreamInfo !== expectedStreamInfo)) return;

        this.preloadCache.delete(trackId);

        const preloader = cachedStreamInfo.preloader;
        cachedStreamInfo.preloader = null;
        cachedStreamInfo.preloadedUrl = null;
        if (preloader && preloader !== this.activeElement) {
            preloader.pause();
            preloader.removeAttribute('src');
            preloader.load();
        }
    },

    tryStartPreloadedTrackImmediately({
        track,
        activeElement,
        previousActiveElement,
        currentSequence,
        startTime = 0,
        recursiveCount = 0,
    }) {
        const cachedStreamInfo = this.preloadCache.get(track.id);
        const streamInfo = cachedStreamInfo;
        const streamUrl = streamInfo?.url;
        const canReuseAudioElement = previousActiveElement === this.audio && activeElement === this.audio;

        if (!canReuseAudioElement || !streamUrl) {
            return false;
        }

        this.currentStreamInfo = streamInfo;
        this.refreshServedQuality(track, streamInfo);

        if (streamInfo.rgInfo) {
            this.currentRgValues = streamInfo.rgInfo;
            this.applyReplayGain();
        } else if (streamInfo.rgInfoFallback) {
            this.currentRgValues = streamInfo.rgInfoFallback;
            this.applyReplayGain();
        } else {
            this.currentRgValues = null;
            this.applyReplayGain();
            this.backfillReplayGainFromTrack(track, currentSequence);
        }

        const retryImmediateHandoff = async (error) => {
            if (this.playbackSequence !== currentSequence || this.currentTrack?.id !== track.id) {
                return;
            }

            console.error('Immediate preloaded handoff failed:', error);
            // Do not retry the same failed preload/short-lived signed URL. The
            // normal path will request a fresh stream descriptor from the API.
            await this.discardCachedPreload(track.id, cachedStreamInfo);
            await this.playTrackFromQueue(startTime, recursiveCount, false);
        };

        activeElement.src = streamUrl;
        this.applyAudioEffects();

        if (startTime > 0) {
            activeElement.currentTime = startTime;
        }

        void this.safePlay(activeElement)
            .then((played) => {
                if (!played) {
                    return retryImmediateHandoff(new Error('Immediate Handoff Did Not Start Playback')).catch(
                        console.error
                    );
                }

                if (this.playbackSequence !== currentSequence || this.currentTrack?.id !== track.id) {
                    return;
                }

                this.preloadNextTracks();
            })
            .catch((error) => retryImmediateHandoff(error).catch(console.error));

        return true;
    },

    getNextCrossfadeCandidate() {
        const currentQueue = this.getCurrentQueue();
        if (currentQueue.length < 2 || this.repeatMode === REPEAT_MODE.ONE) return null;

        let index = this.currentQueueIndex + 1;
        if (index >= currentQueue.length) {
            if (this.repeatMode !== REPEAT_MODE.ALL) return null;
            index = 0;
        }

        for (let checked = 0; checked < currentQueue.length; checked++) {
            const track = currentQueue[index];
            if (track && !track.isUnavailable && !contentBlockingSettings.shouldHideTrack(track)) {
                return { index, track };
            }
            index = (index + 1) % currentQueue.length;
        }
        return null;
    },

    getNextCrossfadeLeadingSilenceSeconds() {
        const candidate = this.getNextCrossfadeCandidate();
        if (!candidate) return 0;
        return Math.max(
            0,
            Number(this.preloadCache.get(candidate.track.id)?.crossfadeSilenceBoundaries?.leadingSilenceSeconds || 0)
        );
    },

    getCrossfadeStreamInfo(streamInfo) {
        return streamInfo;
    },

    async prepareCrossfadeWaveform(track, streamInfo) {
        if (!track || !streamInfo) return null;
        if (streamInfo.crossfadeSilenceBoundaries) return streamInfo.crossfadeSilenceBoundaries;

        const waveform = streamInfo.waveform || track.waveform || null;
        const waveData = await waveformGenerator.loadWaveformData(waveform, track.id);
        let samples = waveData?.samples || null;
        if (!samples?.length && waveData?.pngUrl) {
            samples = await waveformGenerator.loadWaveformPngSamples(waveData.pngUrl);
        }
        if (!samples?.length) return null;

        let duration = Number(waveData.durationSeconds || track.duration || 0);
        if (duration > 10000) duration /= 1000;
        if (!Number.isFinite(duration) || duration <= 0) return null;

        const boundaries = waveformGenerator.getSilenceBoundaries(samples, duration);
        streamInfo.crossfadeSilenceBoundaries = boundaries;
        return boundaries;
    },

    canCrossfadeStream(track, streamInfo) {
        if (!track || track.type === 'video' || track.isLocal || track.isTracker || track.isPodcast) return false;
        const streamUrl = streamInfo?.url;
        if (!streamUrl || typeof streamUrl !== 'string') return false;

        const playbackType = String(streamInfo.playbackType || '').toLowerCase();
        const mimeType = String(streamInfo.mimeType || streamInfo.mediaMimeType || '').toLowerCase();
        return !(
            playbackType.includes('dash') ||
            playbackType.includes('hls') ||
            mimeType.includes('dash') ||
            mimeType.includes('mpegurl') ||
            streamUrl.includes('.mpd') ||
            streamUrl.includes('.m3u8')
        );
    },

    async crossfadeToNext(durationSeconds = 5, options = {}) {
        if (this._crossfadePromise) return this._crossfadePromise;
        const { removeSilence = false, fadeStartTime: requestedFadeStartTime = null } = options;

        this._crossfadePromise = (async () => {
            const candidate = this.getNextCrossfadeCandidate();
            const oldElement = this.activeElement;
            if (!candidate || oldElement !== this.audio || oldElement.paused) return false;

            const nextElement = this.audioElements.find((element) => element !== oldElement);
            if (!nextElement) return false;

            let streamInfo;
            try {
                streamInfo =
                    this.preloadCache.get(candidate.track.id) ||
                    (await this.api.getStreamUrl(candidate.track.id, this.quality, { track: candidate.track }));
            } catch {
                return false;
            }
            streamInfo = this.getCrossfadeStreamInfo(streamInfo);
            await this.prepareCrossfadeWaveform(candidate.track, streamInfo);
            if (!this.canCrossfadeStream(candidate.track, streamInfo)) return false;

            const sequence = this.playbackSequence;
            const nextVolume = this.getEffectiveVolume(streamInfo.rgInfo || streamInfo.rgInfoFallback || null);
            const oldOutputGainNode = audioContextManager.volumeNode?.gain;
            if (!oldOutputGainNode) return false;
            const oldOutputGain = oldOutputGainNode.value;
            let crossfadeOutput = null;

            try {
                nextElement.pause();
                nextElement.volume = nextVolume;
                nextElement.playbackRate = oldElement.playbackRate;
                nextElement.preservesPitch = oldElement.preservesPitch;

                const targetUrl = getProxyUrl(streamInfo.url);
                const alreadyPreloaded =
                    streamInfo.preloader === nextElement &&
                    (streamInfo.preloadedUrl === nextElement.src || targetUrl === nextElement.src);
                if (!alreadyPreloaded) {
                    nextElement.removeAttribute('src');
                    nextElement.load();
                    nextElement.preload = 'auto';
                    nextElement.src = targetUrl;
                    nextElement.load();
                }

                const canPlay = await this.waitForCanPlayOrTimeout(nextElement, 10000);
                if (!canPlay || this.playbackSequence !== sequence) return false;

                crossfadeOutput = audioContextManager.createCrossfadeOutput(nextElement);
                if (!crossfadeOutput) return false;

                await nextElement.play();
                const leadingSilenceSeconds = removeSilence
                    ? Math.max(0, Number(streamInfo.crossfadeSilenceBoundaries?.leadingSilenceSeconds || 0))
                    : 0;
                const fallbackFadeEnd =
                    removeSilence && this.currentSilenceBoundaries?.hasTrailingSilence
                        ? this.currentSilenceBoundaries.trailingSilenceStartTime
                        : oldElement.duration;
                const fadeStartTime = Number.isFinite(Number(requestedFadeStartTime))
                    ? Number(requestedFadeStartTime)
                    : Math.max(0, fallbackFadeEnd - (Number(durationSeconds) || 5));
                while (
                    this.playbackSequence === sequence &&
                    (oldElement.currentTime < fadeStartTime || nextElement.currentTime < leadingSilenceSeconds)
                ) {
                    await new Promise((resolve) => setTimeout(resolve, 16));
                }
                if (this.playbackSequence !== sequence) return false;

                const fadeDurationSeconds = Math.max(1, Math.min(12, Number(durationSeconds) || 5));
                const durationMs = fadeDurationSeconds * 1000;
                const audioContext = audioContextManager.audioContext;
                const canScheduleFade =
                    audioContext &&
                    typeof oldOutputGainNode.setValueCurveAtTime === 'function' &&
                    typeof crossfadeOutput.gainNode.gain.setValueCurveAtTime === 'function';

                let scheduledFade = false;
                if (canScheduleFade) {
                    const pointCount = 128;
                    const oldCurve = new Float32Array(pointCount);
                    const nextCurve = new Float32Array(pointCount);
                    for (let i = 0; i < pointCount; i++) {
                        const progress = i / (pointCount - 1);
                        oldCurve[i] = oldOutputGain * Math.cos((progress * Math.PI) / 2);
                        nextCurve[i] = Math.sin((progress * Math.PI) / 2);
                    }
                    try {
                        const startAt = audioContext.currentTime;
                        oldOutputGainNode.cancelScheduledValues(startAt);
                        crossfadeOutput.gainNode.gain.cancelScheduledValues(startAt);
                        oldOutputGainNode.value = oldOutputGain;
                        crossfadeOutput.gainNode.gain.value = 0;
                        oldOutputGainNode.setValueCurveAtTime(oldCurve, startAt, fadeDurationSeconds);
                        crossfadeOutput.gainNode.gain.setValueCurveAtTime(nextCurve, startAt, fadeDurationSeconds);
                        scheduledFade = true;
                    } catch (e) {
                        // Overlapping AudioParam automation (e.g. EQ/volume setValueAtTime)
                        // can throw NotSupportedError; fall back to a manual JS fade.
                        console.warn('Crossfade scheduling failed, using manual fade:', e);
                    }
                }
                if (scheduledFade) {
                    await new Promise((resolve) => setTimeout(resolve, durationMs));
                } else {
                    const startedAt = performance.now();
                    while (this.playbackSequence === sequence) {
                        const progress = Math.min(1, (performance.now() - startedAt) / durationMs);
                        try {
                            oldOutputGainNode.value = oldOutputGain * Math.cos((progress * Math.PI) / 2);
                            crossfadeOutput.gainNode.gain.value = Math.sin((progress * Math.PI) / 2);
                        } catch {
                            break;
                        }
                        if (progress >= 1) break;
                        await new Promise((resolve) => setTimeout(resolve, 16));
                    }
                }

                if (this.playbackSequence !== sequence) return false;
                const resetAt = audioContextManager.audioContext?.currentTime || 0;
                oldOutputGainNode.cancelScheduledValues?.(resetAt);
                oldOutputGainNode.value = oldOutputGain;
                oldElement.pause();
                this.currentQueueIndex = candidate.index;

                await this.playTrackFromQueue(0, 0, false, {
                    preserveGestureToken: true,
                    preparedPlayback: {
                        element: nextElement,
                        previousElement: oldElement,
                        streamInfo,
                        crossfadeOutput,
                    },
                });
                this.preloadCache.delete(candidate.track.id);
                crossfadeOutput = null;
                return this.audio === nextElement && !nextElement.paused;
            } catch (error) {
                console.warn('Crossfade failed, falling back to silence skip:', error);
                return false;
            } finally {
                if (crossfadeOutput) crossfadeOutput.disconnect();
                if (this.audio !== nextElement) {
                    nextElement.pause();
                    nextElement.removeAttribute('src');
                    nextElement.load();
                }
                oldOutputGainNode.value = oldOutputGain;
            }
        })();

        try {
            return await this._crossfadePromise;
        } finally {
            this._crossfadePromise = null;
        }
    },
};
