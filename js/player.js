import {
    normalizeQualityToken,
    REPEAT_MODE,
    getTrackTitle,
    getTrackArtistsHTML,
    getTrackYearDisplay,
    getTrackArtists,
    formatTime,
    escapeHtml,
} from './utils.js';
import { isIos, isSafari } from './platform-detection.js';
import {
    radioSettings,
    autoplaySettings,
    replayGainSettings,
    exponentialVolumeSettings,
    audioEffectsSettings,
    contentBlockingSettings,
    trackDateSettings,
} from './storage.js';
import { audioContextManager } from './audio-context.js';
import { getReplayGainScale } from './replay-gain.js';
import { getProxyUrl } from './proxy-utils.js';
import { getPlayerPresenter } from './playerPresenter.js';
import { withPlaybackSession } from './playback-session.js';
import { showNotification } from './notifications.js';
import { SVG_PLAY, SVG_PAUSE, SVG_PLAY_LARGE, SVG_PAUSE_LARGE } from './icons.js';
import { servedBadgeHTML, probeStream } from './stream-badge.js';

import { playerQueue } from './player/queue.js';
import { playerRecommendations } from './player/recommendations.js';
import { playerTransitions } from './player/transitions.js';
import { playerMediaSession } from './player/mediaSession.js';
import { playerSleepTimer } from './player/sleepTimer.js';
import { playerVideo } from './player/video.js';

export class Player {
    static #instance = null;

    static get instance() {
        if (!Player.#instance) {
            throw new Error('Player Is Not Initialized. Call Player.initialize(audioElement, api) First.');
        }
        return Player.#instance;
    }

    /** @private */
    constructor(audioElement, api, quality = 'LOSSLESS') {
        this.audio = audioElement;
        const crossfadeAudio = document.createElement('audio');
        crossfadeAudio.id = 'audio-player-crossfade';
        crossfadeAudio.crossOrigin = 'anonymous';
        crossfadeAudio.preload = 'auto';
        crossfadeAudio.style.display = 'none';
        try {
            audioElement.insertAdjacentElement('afterend', crossfadeAudio);
        } catch {
            /* audio element unavailable; crossfade will be skipped */
        }
        this.audioElements = [audioElement, crossfadeAudio];
        this.video = document.getElementById('video-player');
        this.api = api;
        this.quality = normalizeQualityToken(quality) || quality;
        this.queue = [];
        this.shuffledQueue = [];
        this.originalQueueBeforeShuffle = [];
        this._recentlyPlayedIds = [];
        this._maxRecentlyPlayed = 100;
        this.currentQueueIndex = -1;
        this.shuffleActive = false;
        this.repeatMode = REPEAT_MODE.OFF;
        this.preloadCache = new Map();
        this.crossfadePreloadPlayer = null;
        this._pendingPreload = false;
        setInterval(this.checkPreloadConditions.bind(this), 2000);
        this.preloadAbortController = null;
        this.currentTrack = null;
        this.currentStreamProvider = null;
        this.safariSeekCorrectionSeconds = 0;
        this.seekSequence = 0;
        this.currentRgValues = null;
        this.userVolume = parseFloat(localStorage.getItem('volume') || '0.7');
        this.autoplayBlocked = false;
        this.isLoadingTrack = false;
        this.isIOS = isIos;
        this.isPwa =
            typeof window !== 'undefined' &&
            (window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator?.standalone === true);

        this.hls = null;
        // Sleep timer properties
        this.sleepTimer = null;
        this.sleepTimerEndTime = null;
        this.sleepTimerInterval = null;
        // Artist popular tracks state
        this.artistPopularTracksState = {
            artistId: null,
            offset: 0,
            initialTracks: [],
            isFetching: false,
            hasMore: true,
        };
    }

    static async initialize(audioElement, api, quality) {
        if (Player.#instance) {
            throw new Error('Player Is Already Initialized');
        }

        const player = new Player(audioElement, api, quality);
        await player.init();
        Player.#instance = player;
        return player;
    }

    async init() {
        const handleExactSeekRequest = (event) => {
            if (!Number.isFinite(Number(event.detail?.time))) return;
            event.preventDefault();
            void this.seekTo(event.detail.time, { resume: event.detail.resume === true });
        };
        this.audioElements.forEach((element) => element.addEventListener('exact-seek-request', handleExactSeekRequest));
        if (this.video) {
            this.video.addEventListener('exact-seek-request', handleExactSeekRequest);
        }

        const bufferingOn = (e) => {
            if (e.target !== this.activeElement || e.target.paused) return;
            clearTimeout(this.bufferingTimer);
            this.bufferingTimer = setTimeout(() => {
                const el = this.activeElement;
                if (el === e.target && !el.paused && el.readyState < 3) this.setBuffering(true);
            }, 350);
        };
        const bufferingOff = (e) => {
            if (e.target !== this.activeElement) return;
            clearTimeout(this.bufferingTimer);
            this.setBuffering(false);
            this.renderPlayState();
        };
        const onPlay = (e) => {
            if (e.target !== this.activeElement) return;
            if (e.target.readyState < 3) this.setBuffering(true);
            this.renderPlayState();
        };
        [...this.audioElements, this.video].filter(Boolean).forEach((element) => {
            element.addEventListener('waiting', bufferingOn);
            element.addEventListener('stalled', bufferingOn);
            element.addEventListener('play', onPlay);
            ['playing', 'pause', 'error', 'emptied', 'ended'].forEach((type) =>
                element.addEventListener(type, bufferingOff)
            );
        });

        // Apply audio effects when track is ready
        this.audioElements.forEach((element) => {
            element.addEventListener('canplay', () => {
                if (this.activeElement === element) this.applyAudioEffects();
            });
        });
        if (this.video) {
            this.video.addEventListener('canplay', () => {
                this.applyAudioEffects();
            });
        }

        this.loadQueueState();
        this.restorePlaybackPosition();
        this.trackPlaybackPosition();
        await this.setupMediaSession();

        this.radioEnabled = radioSettings.isEnabled();
        this.radioSeeds = [];
        this.isFetchingRadio = false;
        this.radioFetchPromise = null;

        this.autoplayEnabled = autoplaySettings.isEnabled();
        this.autoplaySeeds = [];
        this.isFetchingAutoplay = false;
        this.autoplayFetchPromise = null;
        this._recentlyPlayedIds = [];
        this._maxRecentlyPlayed = 100;

        this.playbackSequence = 0;

        window.addEventListener('beforeunload', async () => {
            await this.saveQueueState();
            import('./listening-tracker.js')
                .then(({ listeningTracker }) => {
                    listeningTracker.onTrackEnd();
                    listeningTracker.forceFlush();
                })
                .catch(() => {});
        });

        document.addEventListener('visibilitychange', async () => {
            const el = this.activeElement;
            if (document.visibilityState === 'hidden' && !el.paused) {
                void audioContextManager.resume();
            }
            if (document.visibilityState === 'visible' && !el.paused) {
                if (!audioContextManager.isReady()) {
                    audioContextManager.init(el);
                }
                await audioContextManager.resume();
            }
            if (document.visibilityState === 'visible' && this.autoplayBlocked) {
                this.autoplayBlocked = false;
                el.play().catch(() => {});
            }
        });

        this._setupVideoSync();
        this._setupAnimatedCoverSync();
    }

    setVolume(value) {
        this.userVolume = Math.max(0, Math.min(1, value));
        localStorage.setItem('volume', this.userVolume);
        this.applyReplayGain();
    }

    shouldUseNativeVolumeControl() {
        return isSafari;
    }

    applyReplayGain() {
        const effectiveVolume = this.getEffectiveVolume(this.currentRgValues);
        const el = this.activeElement;
        if (audioContextManager.isReady() && !this.shouldUseNativeVolumeControl()) {
            el.volume = 1.0; // Reset native volume to 1.0 when using Web Audio
            audioContextManager.setVolume(effectiveVolume);
        } else {
            // Safari's native HLS pipeline can bypass MediaElementAudioSourceNode,
            // so its audible volume must be controlled on the media element.
            // Keep the Web Audio gain at unity to avoid applying the gain twice
            // for progressive sources that do pass through the graph.
            audioContextManager.setVolume(1); // Reset Web Audio volume to 1.0 when using native
            el.volume = effectiveVolume;
        }
    }

    getEffectiveVolume(rgValues = null) {
        const mode = replayGainSettings.getMode(); // 'off', 'track', 'album'
        const scale = getReplayGainScale(rgValues, {
            mode,
            preampDb: replayGainSettings.getPreamp(),
        });

        // Apply exponential volume curve if enabled
        const curvedVolume = exponentialVolumeSettings.applyCurve(this.userVolume);

        // Calculate effective volume
        return Math.max(0, Math.min(1, curvedVolume * scale * (this._sleepFade ?? 1)));
    }

    applyAudioEffects() {
        const speed = audioEffectsSettings.getSpeed();
        const el = this.activeElement;

        if (el.playbackRate !== speed) {
            // Browsers only support ~0.0625–16; values outside that throw
            // NotSupportedError. Clamp defensively.
            const clamped = Math.max(0.0625, Math.min(16, Number(speed) || 1));
            try {
                el.playbackRate = clamped;
            } catch {
                /* unsupported rate; keep current */
            }
        }

        const preservePitch = audioEffectsSettings.isPreservePitchEnabled();
        if (el.preservesPitch !== preservePitch) {
            el.preservesPitch = preservePitch;
            // Firefox support
            if (el.mozPreservesPitch !== undefined) {
                el.mozPreservesPitch = preservePitch;
            }
        }
    }

    setPlaybackSpeed(speed) {
        const parsed = parseFloat(speed);
        // Browsers only accept ~0.0625–16; clamp so setting an extreme rate
        // cannot throw NotSupportedError.
        const validSpeed = Math.max(0.0625, Math.min(16, isNaN(parsed) ? 1.0 : parsed));
        audioEffectsSettings.setSpeed(validSpeed);
        this.applyAudioEffects();
    }

    setPreservePitch(enabled) {
        audioEffectsSettings.setPreservePitch(enabled);
        this.applyAudioEffects();
    }

    setQuality(quality) {
        this.quality = normalizeQualityToken(quality) || quality;
    }

    backfillReplayGainFromTrack(_track, _currentSequence) {}

    async prepareNativePlayback(element, streamUrl, { singleUse = false } = {}) {
        element.pause();
        element.removeAttribute('src');
        element.load();
        element.preload = singleUse ? 'none' : 'auto';
        element.src = getProxyUrl(streamUrl);
        // Safari needs an explicit load after replacing a failed source.
        element.load();
    }

    /**
     * Plays a file that carries no replay gain data: podcasts, tracker files, and local files.
     * Resolves to false when it did not start or another track took over.
     */
    async playDirectFile(element, url, startTime, sequence) {
        if (this.playbackSequence !== sequence) return false;

        this.currentRgValues = null;
        this.applyReplayGain();
        element.src = url;
        this.applyAudioEffects();

        // Blob URLs restart when played before they are ready
        const canPlay = await this.waitForCanPlayOrTimeout(element);
        if (!canPlay || this.playbackSequence !== sequence) return false;

        if (startTime > 0) element.currentTime = startTime;
        return this.safePlay(element);
    }

    async playTrackFromQueue(startTime = 0, recursiveCount = 0, _isRetry = false, options = {}) {
        this.resumePosition = 0;
        const { preserveGestureToken = false, preparedPlayback = null } = options;

        const currentSequence = ++this.playbackSequence;
        const currentQueue = this.shuffleActive ? this.shuffledQueue : this.queue;
        if (this.currentQueueIndex < 0 || this.currentQueueIndex >= currentQueue.length) {
            return;
        }

        const track = currentQueue[this.currentQueueIndex];
        if (track.isUnavailable) {
            console.warn(`Attempted to play unavailable track: ${track.title}. Skipping...`);
            await this.playNext();
            return;
        }

        if (contentBlockingSettings.shouldHideTrack(track)) {
            console.warn(`Attempted to play blocked track: ${track.title}. Skipping...`);
            await this.playNext();
            return;
        }

        this.setLoadingState(true);
        this.resetProgressUI();

        const previousActiveElement = preparedPlayback?.previousElement || this.activeElement;
        const shouldPreserveGestureToken =
            preserveGestureToken && previousActiveElement === this.audio && track.type !== 'video';

        // Proactively fetch more artist tracks when the last track starts playing
        console.log('[playTrackFromQueue] Check for fetch:', {
            radioEnabled: this.radioEnabled,
            artistId: this.artistPopularTracksState.artistId,
            hasMore: this.artistPopularTracksState.hasMore,
            isFetching: this.artistPopularTracksState.isFetching,
            currentIndex: this.currentQueueIndex,
            queueLength: currentQueue.length,
            isLastTrack: this.currentQueueIndex >= currentQueue.length - 1,
        });

        if (this.shouldFetchMoreArtistPopularTracks(currentQueue)) {
            if (shouldPreserveGestureToken) {
                void this.fetchMoreArtistPopularTracksForPlayback(currentQueue).catch(console.error);
            } else {
                await this.fetchMoreArtistPopularTracksForPlayback(currentQueue);
            }
        }

        if (shouldPreserveGestureToken) {
            void this.saveQueueState().catch(console.error);
        } else {
            await this.saveQueueState();
        }

        this.currentTrack = track;
        this.currentStreamProvider = null;
        this.safariSeekCorrectionSeconds = 0;
        this.seekSequence += 1;
        this.addToRecentlyPlayed(track.id);
        const trackTitle = getTrackTitle(track);
        const trackArtistsHTML = getTrackArtistsHTML(track);
        const yearDisplay = getTrackYearDisplay(track);

        const trackInfo = document.querySelector('.now-playing-bar .track-info');
        const coverEl = trackInfo?.querySelector('.cover:not(#audio-player):not(#video-player)');

        const isVideoTrack = track.type === 'video';
        const activeElement = preparedPlayback?.element || (isVideoTrack ? this.video : this.audio);
        if (preparedPlayback && !isVideoTrack) {
            this.audio = activeElement;
            this.syncDurationUI(
                activeElement,
                track.duration ?? preparedPlayback.streamInfo?.waveform?.duration_ms ?? null
            );
        }
        const inactiveElement = isVideoTrack ? this.audio : this.video;
        if (this.hls) {
            this.hls.destroy();
            this.hls = null;
        }

        if (inactiveElement) {
            inactiveElement.pause();
            inactiveElement.src = '';
            inactiveElement.removeAttribute('src');
            inactiveElement.load();
            inactiveElement.style.display = 'none';
            if (inactiveElement.parentElement !== document.body) {
                document.body.appendChild(inactiveElement);
            }
        }

        if (activeElement && !preparedPlayback) {
            activeElement.pause();
            activeElement.src = '';
            activeElement.removeAttribute('src');
            activeElement.load();
        }

        audioContextManager.changeSource(activeElement);
        preparedPlayback?.crossfadeOutput?.disconnect();

        if (isVideoTrack) {
            if (coverEl) coverEl.style.display = 'none';
            if (this.video) {
                const isInFullscreen = document.getElementById('fullscreen-cover-overlay')?.style.display === 'flex';

                if (!isInFullscreen) {
                    this.video.style.display = 'block';
                    this.video.className = 'cover video-cover-mirror';
                    this.video.style.width = '56px';
                    this.video.style.height = '56px';
                    this.video.style.borderRadius = 'var(--radius-sm)';
                    this.video.style.objectFit = 'cover';
                    this.video.style.gridArea = 'none';
                    this.video.muted = false;

                    if (trackInfo && this.video.parentElement !== trackInfo) {
                        trackInfo.insertBefore(this.video, trackInfo.firstChild);
                    }
                }
            }
        } else {
            if (coverEl) {
                coverEl.style.display = 'block';
                const coverId = track.image || track.cover || track.album?.cover;
                const coverUrl = this.api.getCoverUrl(coverId);
                let imgEl = coverEl;
                if (coverEl.tagName === 'VIDEO') {
                    imgEl = document.createElement('img');
                    imgEl.crossOrigin = 'anonymous';
                    imgEl.referrerPolicy = 'no-referrer';
                    imgEl.className = coverEl.className;
                    imgEl.id = coverEl.id;
                    coverEl.replaceWith(imgEl);
                }

                if (imgEl.getAttribute('src') !== coverUrl) {
                    imgEl.crossOrigin = 'anonymous';
                    imgEl.src = coverUrl;
                }
                this.ensureNowPlayingCover(track, imgEl);
            }
            if (this.audio) {
                const isInFullscreen = document.getElementById('fullscreen-cover-overlay')?.style.display === 'flex';
                if (!isInFullscreen) {
                    this.audio.style.display = 'none';
                }
            }
        }
        this.updateNowPlayingTitle(track);
        const albumEl = document.querySelector('.now-playing-bar .album');
        if (albumEl) {
            const albumTitle = track.album?.title || '';
            if (track.album?.id && albumTitle && albumTitle !== trackTitle) {
                albumEl.textContent = albumTitle;
                albumEl.href = `/album/${encodeURIComponent(track.album.id)}`;
                albumEl.style.display = 'block';
                void this.api.catalogEntityId?.(track, 'album', track.album.id).then((resolvedId) => {
                    if (!resolvedId || this.currentTrack !== track) return;
                    const href = `/album/${encodeURIComponent(resolvedId)}`;
                    albumEl.href = href;
                    const titleEl = document.querySelector('.now-playing-bar .title');
                    if (titleEl && titleEl.hasAttribute('href')) titleEl.href = href;
                });
            } else {
                albumEl.textContent = '';
                albumEl.removeAttribute('href');
                albumEl.style.display = 'none';
            }
        }
        const artistEl = document.querySelector('.now-playing-bar .artist');
        artistEl.innerHTML = trackArtistsHTML + yearDisplay;

        // Fetch album release date in background if missing
        if (!yearDisplay && track.album?.id) {
            this.loadAlbumYear(track, trackArtistsHTML, artistEl);
        }

        document.title = `${trackTitle} • ${getTrackArtists(track)}`;

        this.updatePlayingTrackIndicator();
        this.updateMediaSession(track);
        this.updateMediaSessionPlaybackState();

        try {
            let streamUrl;

            const isTracker = track.isTracker || (track.id && String(track.id).startsWith('tracker-'));
            const isPodcast = track.isPodcast || (track.id && String(track.id).startsWith('podcast_'));

            if (isPodcast) {
                streamUrl = track.enclosureUrl;
                if (!streamUrl) {
                    console.warn(`Podcast episode ${trackTitle} audio URL is missing. Skipping.`);
                    track.isUnavailable = true;
                    await this.playNext();
                    return;
                }

                if (!(await this.playDirectFile(activeElement, streamUrl, startTime, currentSequence))) return;
            } else if (isTracker || (track.audioUrl && !track.isLocal)) {
                streamUrl = track.audioUrl;

                if (
                    (!streamUrl || (typeof streamUrl === 'string' && streamUrl.startsWith('blob:'))) &&
                    track.remoteUrl
                ) {
                    streamUrl = track.remoteUrl;
                }

                if (!streamUrl) {
                    console.warn(`Track ${trackTitle} audio URL is missing. Skipping.`);
                    track.isUnavailable = true;
                    await this.playNext();
                    return;
                }

                if (isTracker && !streamUrl.startsWith('blob:') && streamUrl.startsWith('http')) {
                    try {
                        const response = await fetch(streamUrl);
                        if (response.ok) {
                            const blob = await response.blob();
                            streamUrl = URL.createObjectURL(blob);
                        }
                    } catch (e) {
                        console.warn('Failed to fetch tracker blob, trying direct link', e);
                    }
                }

                if (!(await this.playDirectFile(activeElement, streamUrl, startTime, currentSequence))) return;
            } else if (track.isLocal && track.file) {
                streamUrl = URL.createObjectURL(track.file);
                if (!(await this.playDirectFile(activeElement, streamUrl, startTime, currentSequence))) return;
            } else if (track.type === 'video') {
                const presenter = getPlayerPresenter();
                if (presenter) {
                    const isInFullscreen =
                        document.getElementById('fullscreen-cover-overlay')?.style.display === 'flex';
                    if (!isInFullscreen) {
                        const lyricsManager = presenter.lyricsManager;
                        presenter.showFullscreenCover(track, this.getNextTrack(), lyricsManager, activeElement);
                    }
                }

                streamUrl = await this.api.getVideoStreamUrl(track.id);
                if (this.playbackSequence !== currentSequence) return;

                if (streamUrl.includes('.m3u8') || streamUrl.includes('application/vnd.apple.mpegurl')) {
                    await this.setupHlsVideo(activeElement, streamUrl, null);
                } else {
                    activeElement.src = streamUrl;
                }

                this.applyAudioEffects();

                if (startTime > 0) {
                    activeElement.currentTime = startTime;
                }

                await this.safePlay(activeElement);
            } else {
                if (
                    shouldPreserveGestureToken &&
                    this.tryStartPreloadedTrackImmediately({
                        track,
                        activeElement,
                        previousActiveElement,
                        currentSequence,
                        startTime,
                        recursiveCount,
                    })
                ) {
                    return;
                }

                // Manifest ReplayGain: prefer it, supplement with track info if needed
                const retry = this.listenRetry?.id === track.id ? this.listenRetry.attempt : 0;
                const cachedPreload = retry ? null : this.preloadCache.get(track.id);
                const cachedStreamInfo = preparedPlayback ? null : cachedPreload;
                const streamInfoPromise = preparedPlayback?.streamInfo
                    ? Promise.resolve(preparedPlayback.streamInfo)
                    : cachedStreamInfo
                      ? Promise.resolve({ ...cachedStreamInfo, url: withPlaybackSession(cachedStreamInfo.url) })
                      : this.api.getStreamUrl(track.id, this.quality, { track, attempt: retry });

                // We only need the legacy track info if we missed getting ReplayGain from the manifest endpoint
                let resolvedStreamInfo = await streamInfoPromise;
                if (this.playbackSequence !== currentSequence) return;

                streamUrl = resolvedStreamInfo.url;
                this.currentStreamInfo = resolvedStreamInfo;
                this.currentStreamProvider = resolvedStreamInfo.provider || null;
                track.playbackQualityInfo = {
                    codec: resolvedStreamInfo.codec,
                    quality: resolvedStreamInfo.quality,
                    lossless: resolvedStreamInfo.lossless,
                    bitDepth: resolvedStreamInfo.bitDepth,
                    sampleRateHz: resolvedStreamInfo.sampleRateHz || resolvedStreamInfo.sampleRate,
                    bitrateKbps: resolvedStreamInfo.bitrateKbps,
                    channels: resolvedStreamInfo.channels,
                    channelLayout: resolvedStreamInfo.channelLayout,
                };
                if (resolvedStreamInfo.provider === 'legacy' && resolvedStreamInfo.quality) {
                    track.legacyQualitySelected = resolvedStreamInfo.quality;
                    track.legacyQualityDisplay = resolvedStreamInfo.qualityDisplay;
                    if (this.currentTrack?.id === track.id) {
                        this.currentTrack.legacyQualitySelected = resolvedStreamInfo.quality;
                        this.currentTrack.legacyQualityDisplay = resolvedStreamInfo.qualityDisplay;
                    }
                    this.updateNowPlayingTitle(track);
                }

                this.refreshServedQuality(track, resolvedStreamInfo);

                this.currentWaveform = resolvedStreamInfo.waveform || null;
                this.currentSilenceBoundaries = null;
                this._skippedLeadingSilence = false;
                this._crossfadingTrack = false;
                this._crossfadeUnavailable = false;
                window.dispatchEvent(new CustomEvent('waveform-update'));

                if (resolvedStreamInfo.rgInfo) {
                    this.currentRgValues = resolvedStreamInfo.rgInfo;
                } else if (resolvedStreamInfo.rgInfoFallback) {
                    this.currentRgValues = resolvedStreamInfo.rgInfoFallback;
                } else {
                    this.currentRgValues = null;
                }
                this.applyReplayGain();

                if (this.playbackSequence !== currentSequence) return;

                if (preparedPlayback) {
                    this.applyAudioEffects();
                    if (activeElement.paused) {
                        const played = await this.safePlay(activeElement);
                        if (!played) return;
                    } else {
                        activeElement.dispatchEvent(new Event('play'));
                    }
                } else {
                    await this.prepareNativePlayback(activeElement, streamUrl, {
                        singleUse: Boolean(resolvedStreamInfo.singleUse),
                    });
                    if (this.playbackSequence !== currentSequence) return;
                    this.applyAudioEffects();

                    if (startTime > 0) {
                        await this.seekTo(startTime);
                    }
                    const played = await this.safePlay(activeElement);
                    if (!played) return;
                }
            }

            this.preloadNextTracks();
        } catch (error) {
            if (this.playbackSequence !== currentSequence) return;
            if (error && (error.name === 'NotAllowedError' || error.name === 'AbortError')) {
                this.autoplayBlocked = true;
                return;
            }

            if (error?.code === 'CONTENT_BLOCKED') {
                console.warn(`Attempted to play blocked track: ${trackTitle}. Skipping...`);
                await this.playNext();
                return;
            }

            console.error(`Could not play track: ${trackTitle}`, error);
            if (error?.code === 'UNSUPPORTED_PLAYBACK_CODEC' || error?.code === 'STRICT_QUALITY_UNAVAILABLE') {
                showNotification(error.message);
            } else {
                this.reportUnavailable(track, error);
            }
        } finally {
            if (this.playbackSequence === currentSequence) {
                this.setLoadingState(false);
            }
        }
    }

    setBuffering(isBuffering) {
        if (this.isBuffering === isBuffering) return;
        this.isBuffering = isBuffering;
        this.renderPlayState();
    }

    renderLoader(isLoading) {
        document
            .querySelectorAll('.now-playing-bar, #fullscreen-cover-overlay')
            .forEach((el) => el.classList.toggle('is-loading', isLoading));
    }

    playVisualState() {
        if (this.isLoadingTrack || this.isBuffering) return 'loading';
        return (this.activeElement?.paused ?? true) ? 'paused' : 'playing';
    }

    renderPlayState() {
        const state = this.playVisualState();
        const loading = state === 'loading';
        this.renderLoader(loading);
        document
            .getElementById('fullscreen-cover-overlay')
            ?.classList.toggle('fullscreen-paused', this.activeElement?.paused ?? true);
        const spinner = (size) =>
            `<svg class="animate-spin" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`;
        const targets = [
            [document.querySelector('.now-playing-bar .play-pause-btn'), 20, SVG_PLAY, SVG_PAUSE],
            [document.getElementById('fs-play-pause-btn'), 32, SVG_PLAY_LARGE, SVG_PAUSE_LARGE],
        ];
        for (const [btn, size, play, pause] of targets) {
            if (!btn || btn.dataset.state === state) continue;
            btn.dataset.state = state;
            btn.innerHTML = loading ? spinner(size) : state === 'paused' ? play(size) : pause(size);
            const label = state === 'playing' ? 'Pause' : state === 'paused' ? 'Play' : 'Loading';
            btn.dataset.tooltip = label;
            btn.setAttribute('aria-label', label);
        }
    }

    recoverMidPlay(element, reason) {
        const track = this.currentTrack;
        if (!track || track.isLocal) return false;
        const pos = element?.currentTime || 0;
        let rec = this.midPlayRecovery;
        if (!rec || rec.id !== track.id || Date.now() - rec.at > 60000) {
            if (pos < 1) return false;
            rec = this.midPlayRecovery = { id: track.id, count: 0, pos, at: Date.now() };
        }
        if (rec.count >= 3) {
            this.midPlayRecovery = null;
            return false;
        }
        rec.count++;
        rec.at = Date.now();
        if (pos >= 1) rec.pos = pos;
        console.warn(`${reason}, retrying (${rec.count}/3)`);
        this.setBuffering(true);
        const delay = 750 * 2 ** (rec.count - 1);
        setTimeout(() => {
            if (this.currentTrack?.id !== track.id || this.midPlayRecovery !== rec) return;
            void this.playTrackFromQueue(rec.pos);
        }, delay);
        return true;
    }

    failover(element, reason) {
        const track = this.currentTrack;
        const failed = this.currentStreamInfo;
        if (!track || track.isLocal || !failed?.listenId) return false;
        const attempt = (failed.attempt || 0) + 1;
        if (attempt > 3) return false;
        this.listenRetry = { id: track.id, attempt };
        this.preloadCache.delete(track.id);
        for (const c of [this.api, this.api?.tracksStreamerAPI]) {
            for (const k of [...(c?.streamCache?.keys?.() || [])]) {
                if (String(k).includes(String(track.id))) c.streamCache.delete(k);
            }
        }
        console.warn(`${reason}, trying another source`);
        this.setBuffering(true);
        void this.playTrackFromQueue(element?.currentTime || 0, 0, false, { preserveGestureToken: true });
        return true;
    }

    reportUnavailable(track, error, { duringPlayback = false } = {}) {
        if (!track || track.isLocal) return;
        if (this.midPlayRecovery?.id === track.id && this.recoverMidPlay(this.activeElement, 'Retry failed')) return;
        const now = Date.now();
        if (this.lastUnavailable?.id === track.id && now - this.lastUnavailable.at < 30000) return;
        this.lastUnavailable = { id: track.id, at: now };
        const title = track.title ? `“${track.title}”` : 'This Track';
        const message = duringPlayback
            ? `Could Not Play ${title} on This Device. Try Playing It Again.`
            : `${title} Is Not Available From Any Source Right Now`;
        showNotification(message, { type: 'error', reportIssue: true, error });
    }

    setLoadingState(isLoading) {
        this.isLoadingTrack = isLoading;
        if (!isLoading) this.isBuffering = false;
        clearTimeout(this.bufferingTimer);
        this.renderPlayState();
    }

    resetProgressUI() {
        document.querySelectorAll('#progress-fill, #fs-progress-fill').forEach((el) => (el.style.width = '0%'));
        document.querySelectorAll('#current-time, #fs-current-time').forEach((el) => (el.textContent = '0:00'));
        document.querySelectorAll('#total-duration, #fs-total-duration').forEach((el) => (el.textContent = '0:00'));
        document.querySelectorAll('#progress-bar, #fs-progress-bar').forEach((el) => {
            el.setAttribute('aria-disabled', 'true');
            el.setAttribute('aria-valuenow', '0');
            el.setAttribute('aria-valuemax', '1');
            el.removeAttribute('aria-valuetext');
            el.style.webkitMaskImage = '';
            el.style.maskImage = '';
            el.style.removeProperty('--waveform-mask-image');
            el.style.removeProperty('--waveform-mask-width');
            el.style.removeProperty('--waveform-geometry-width');
            el.querySelectorAll('.waveform-image, .waveform-geometry').forEach((element) => element.remove());
            el.classList.remove('has-waveform', 'waveform-loaded');
        });
    }

    syncDurationUI(element = this.activeElement, fallbackDuration = this.currentTrack?.duration) {
        let duration = Number(element?.duration);
        if (!Number.isFinite(duration) || duration <= 0) {
            duration = Number(fallbackDuration);
            if (duration > 10000) duration /= 1000;
        }
        if (!Number.isFinite(duration) || duration <= 0) return false;

        document
            .querySelectorAll('#total-duration, #fs-total-duration')
            .forEach((durationElement) => (durationElement.textContent = formatTime(duration)));
        return true;
    }

    async playAtIndex(index) {
        const currentQueue = this.shuffleActive ? this.shuffledQueue : this.queue;
        if (index >= 0 && index < currentQueue.length) {
            this.currentQueueIndex = index;
            await this.playTrackFromQueue(0, 0);
        }
    }

    async playNext(recursiveCount = 0, options = {}) {
        try {
            const currentQueue = this.getCurrentQueue();
            const isLastTrack = this.currentQueueIndex >= currentQueue.length - 1;

            if (recursiveCount > currentQueue.length) {
                if (this.radioEnabled && isLastTrack) {
                    this.fetchRadioRecommendations().then(async () => {
                        const updatedQueue = this.getCurrentQueue();
                        if (this.currentQueueIndex < updatedQueue.length - 1) {
                            await this.playNext(0, options);
                        }
                    });
                    return;
                }
                if (this.autoplayEnabled && isLastTrack) {
                    this.fetchAutoplayRecommendations().then(async () => {
                        const updatedQueue = this.getCurrentQueue();
                        if (this.currentQueueIndex < updatedQueue.length - 1) {
                            await this.playNext(0, options);
                        }
                    });
                    return;
                }
                if (this.artistPopularTracksState.artistId && this.artistPopularTracksState.hasMore) {
                    const newTracks = await this.fetchMoreArtistPopularTracks();
                    if (newTracks && newTracks.length > 0) {
                        await this.addToQueue(newTracks);
                        await this.playNext(0, options);
                    } else {
                        this.activeElement.pause();
                    }
                    return;
                }
                this.activeElement.pause();
                return;
            }

            if (
                this.repeatMode === REPEAT_MODE.ONE &&
                !currentQueue[this.currentQueueIndex]?.isUnavailable &&
                !contentBlockingSettings.shouldHideTrack(currentQueue[this.currentQueueIndex])
            ) {
                await this.playTrackFromQueue(0, recursiveCount, false, options);
                return;
            }

            if (!isLastTrack) {
                this.currentQueueIndex++;
            } else if (this.radioEnabled) {
                this.fetchRadioRecommendations().then(async () => {
                    const updatedQueue = this.getCurrentQueue();
                    if (this.currentQueueIndex < updatedQueue.length - 1) {
                        await this.playNext(0, options);
                    }
                });
                return;
            } else if (this.autoplayEnabled) {
                this.fetchAutoplayRecommendations().then(async () => {
                    const updatedQueue = this.getCurrentQueue();
                    if (this.currentQueueIndex < updatedQueue.length - 1) {
                        await this.playNext(0, options);
                    }
                });
                return;
            } else if (this.artistPopularTracksState.artistId && this.artistPopularTracksState.hasMore) {
                const newTracks = await this.fetchMoreArtistPopularTracks();
                if (newTracks && newTracks.length > 0) {
                    await this.addToQueue(newTracks);
                    this.currentQueueIndex++;
                    await this.playTrackFromQueue(0, recursiveCount, false, options);
                    return;
                }

                if (this.repeatMode !== REPEAT_MODE.ALL) return;
                this.currentQueueIndex = 0;
            } else if (this.repeatMode === REPEAT_MODE.ALL) {
                this.currentQueueIndex = 0;
            } else {
                return;
            }

            const nextTrack = currentQueue[this.currentQueueIndex];
            if (nextTrack?.isUnavailable || contentBlockingSettings.shouldHideTrack(nextTrack)) {
                return this.playNext(recursiveCount + 1, options);
            }

            await this.playTrackFromQueue(0, recursiveCount, false, options);
        } catch (error) {
            console.error(error);
        }
    }

    playPrev(recursiveCount = 0) {
        const el = this.activeElement;
        if (el.currentTime > 3) {
            el.currentTime = 0;
            this.updateMediaSessionPositionState();
        } else if (this.currentQueueIndex > 0) {
            this.currentQueueIndex--;
            const currentQueue = this.shuffleActive ? this.shuffledQueue : this.queue;

            if (recursiveCount > currentQueue.length) {
                console.error('All tracks in queue are unavailable or blocked.');
                el.pause();
                return;
            }

            const track = currentQueue[this.currentQueueIndex];
            if (track?.isUnavailable || contentBlockingSettings.shouldHideTrack(track)) {
                return this.playPrev(recursiveCount + 1);
            }
            import('./listening-tracker.js')
                .then(({ listeningTracker }) => {
                    listeningTracker.onSkip();
                    listeningTracker.forceFlush();
                })
                .catch(() => {});
            void this.playTrackFromQueue(0, recursiveCount);
        }
    }

    get activeElement() {
        return this.currentTrack?.type === 'video' ? this.video : this.audio;
    }

    async handlePlayPause() {
        const el = this.activeElement;
        const hasSource = el.src || el.currentSrc || el.srcObject;

        if (!hasSource || el.error) {
            if (this.currentTrack) {
                const startAt = !el.error ? this.resumePosition || 0 : 0;
                this.resumePosition = 0;
                await this.playTrackFromQueue(startAt, 0);
            }
            return;
        }

        if (el.paused) {
            this.safePlay(el).catch(async (e) => {
                if (e.name === 'NotAllowedError' || e.name === 'AbortError') return;
                console.error('Play failed, reloading track:', e);
                if (this.currentTrack) {
                    await this.playTrackFromQueue(0, 0);
                }
            });
        } else {
            el.pause();
            await this.saveQueueState();
        }
    }

    shouldCorrectSafariSeek() {
        return (isSafari || isIos) && this.currentStreamProvider === 'monochrome';
    }

    clampSeekTime(time, element = this.activeElement) {
        const requested = Number(time);
        const safeTime = Number.isFinite(requested) ? Math.max(0, requested) : 0;
        const duration = Number(element?.duration);
        return Number.isFinite(duration) && duration > 0 ? Math.min(safeTime, duration) : safeTime;
    }

    waitForSeeked(element, timeoutMs = 650) {
        return new Promise((resolve) => {
            let settled = false;
            const finish = () => {
                if (settled) return;
                settled = true;
                clearTimeout(timeout);
                element.removeEventListener('seeked', finish);
                resolve();
            };
            const timeout = setTimeout(finish, timeoutMs);
            element.addEventListener('seeked', finish, { once: true });
        });
    }

    async seekTo(time, { resume = false } = {}) {
        const element = this.activeElement;
        if (!element) return;

        const target = this.clampSeekTime(time, element);
        const sequence = ++this.seekSequence;
        const shouldCorrect = this.shouldCorrectSafariSeek();
        const resumeAfterSeek = resume || (shouldCorrect && !element.paused);
        let correction = shouldCorrect ? this.safariSeekCorrectionSeconds : 0;
        const attempts = shouldCorrect ? 3 : 1;

        if (shouldCorrect && !element.paused) {
            element.pause();
        }

        for (let attempt = 0; attempt < attempts; attempt += 1) {
            const requestedTime = this.clampSeekTime(target + correction, element);
            const seeked = shouldCorrect ? this.waitForSeeked(element) : null;
            element.currentTime = requestedTime;

            if (!shouldCorrect) break;
            await seeked;
            if (sequence !== this.seekSequence || element !== this.activeElement) return;

            const error = target - element.currentTime;
            if (!Number.isFinite(error) || Math.abs(error) <= 0.05) break;

            // Safari can land direct FLAC seeks on a nearby decode point. Measure that
            // miss and compensate instead of applying a fixed timing offset to lyrics.
            correction = Math.max(-2, Math.min(2, correction + error));
        }

        if (shouldCorrect) {
            this.safariSeekCorrectionSeconds = correction;
        }
        this.updateMediaSessionPositionState();
        if (resumeAfterSeek && sequence === this.seekSequence) {
            await this.safePlay(element);
        }
    }

    seekBackward(seconds = 10) {
        const el = this.activeElement;
        const newTime = Math.max(0, el.currentTime - seconds);
        void this.seekTo(newTime);
    }

    seekForward(seconds = 10) {
        const el = this.activeElement;
        const duration = el.duration || 0;
        const newTime = Math.min(duration, el.currentTime + seconds);
        void this.seekTo(newTime);
    }

    loadAlbumYear(track, trackArtistsHTML, artistEl) {
        if (!trackDateSettings.useAlbumYear()) return;

        this.api
            .getAlbum(track.album.id)
            .then(({ album }) => {
                if (album?.releaseDate && this.currentTrack?.id === track.id) {
                    track.album.releaseDate = album.releaseDate;
                    const year = new Date(album.releaseDate).getFullYear();
                    if (!isNaN(year) && artistEl) {
                        artistEl.innerHTML = `${trackArtistsHTML} • ${year}`;
                    }
                }
            })
            .catch(() => {});
    }

    updatePlayingTrackIndicator() {
        const currentTrack = this.getCurrentQueue()[this.currentQueueIndex];
        document.querySelectorAll('.track-item').forEach((item) => {
            item.classList.toggle('playing', currentTrack && item.dataset.trackId == currentTrack.id);
        });

        document.querySelectorAll('.queue-track-item').forEach((item) => {
            const index = parseInt(item.dataset.queueIndex);
            item.classList.toggle('playing', index === this.currentQueueIndex);
        });
    }

    updateNowPlayingTitle(track = this.currentTrack) {
        if (!track) return;
        const titleEl = document.querySelector('.now-playing-bar .title');
        if (!titleEl) return;
        titleEl.innerHTML = `<span class="title-text"><span class="title-scroll">${escapeHtml(getTrackTitle(track))}</span></span>`;
        if (track.album?.id) titleEl.href = `/album/${encodeURIComponent(track.album.id)}`;
        else titleEl.removeAttribute('href');
        const info = this.currentStreamInfo;
        const known = info && info.codec && this.currentTrack?.id === track.id && !track.isLocal;
        const badgeEl = document.querySelector('.now-playing-bar .np-quality');
        if (badgeEl) badgeEl.innerHTML = known ? servedBadgeHTML(info) : '';
    }

    // Reads the real format of the stream being played and updates the badge.
    refreshServedQuality(track, streamInfo) {
        if (!streamInfo || track.isLocal) return;
        this.updateNowPlayingTitle(track);
        if (streamInfo.playbackType !== 'direct' && streamInfo.playbackType) return;
        void probeStream(streamInfo.url, streamInfo.sourceUrl || streamInfo.url).then((probe) => {
            if (!probe || this.currentStreamInfo !== streamInfo) return probe;
            Object.assign(streamInfo, probe, {
                bitrateKbps: probe.bitrateKbps || (probe.lossless ? null : streamInfo.bitrateKbps),
            });
            if (track.playbackQualityInfo) Object.assign(track.playbackQualityInfo, probe);
            this.updateNowPlayingTitle(track);
            return probe;
        });
    }

    async safePlay(element = this.activeElement) {
        try {
            await element.play();
            this.autoplayBlocked = false;
            return true;
        } catch (error) {
            if (error && (error.name === 'NotAllowedError' || error.name === 'AbortError')) {
                this.autoplayBlocked = true;
                return false;
            }
            throw error;
        }
    }

    async waitForCanPlayOrTimeout(element = this.activeElement, timeoutMs = 10000) {
        if (element.readyState >= 2) {
            return true;
        }

        return await new Promise((resolve, reject) => {
            const onCanPlay = () => {
                element.removeEventListener('canplay', onCanPlay);
                element.removeEventListener('error', onError);
                resolve(true);
            };
            const onError = (e) => {
                element.removeEventListener('canplay', onCanPlay);
                element.removeEventListener('error', onError);
                reject(e);
            };
            element.addEventListener('canplay', onCanPlay);
            element.addEventListener('error', onError);

            // Timeout after 10 seconds. Treat as autoplay blocked when backgrounded (esp. iOS PWA).
            setTimeout(() => {
                element.removeEventListener('canplay', onCanPlay);
                element.removeEventListener('error', onError);
                if (document.visibilityState === 'hidden' || (this.isIOS && this.isPwa)) {
                    this.autoplayBlocked = true;
                    resolve(false);
                    return;
                }
                reject(new Error('Timeout Waiting for Audio to Load'));
            }, timeoutMs);
        });
    }
}

Object.assign(
    Player.prototype,
    playerQueue,
    playerRecommendations,
    playerTransitions,
    playerMediaSession,
    playerSleepTimer,
    playerVideo
);
