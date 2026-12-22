import { formatTime } from '../duration.js';
import { REPEAT_MODE } from '../repeatMode.js';
import { formatCount } from '../text.js';
import { getTrackArtists, getTrackTitle } from '../trackMetadata.js';
import { crossfadeSettings, donationPromptSettings, silenceRemovalSettings, waveformSettings } from '../storage.js';
import { showNotification } from '../notifications.js';
import { clearPlaybackSession, isPlaybackSessionRejected, withPlaybackSession } from '../playback-session.js';
import { navigate } from '../router.js';
import { setPlayingTitle } from '../pageMeta.js';
import { db } from '../db.js';
import { syncManager } from '../accounts/pocketbase.js';
import { waveformGenerator } from '../waveform.js';
import { audioContextManager } from '../audio-context.js';
import { hapticLight, hapticMedium } from '../haptics.js';
import { SVG_MUTE, SVG_VOLUME } from '../icons.js';
import { bindSliderKeys, updateSliderValue } from '../ui/components/slider.ts';
import { Player } from '../player.js';

// Wires the player bar: transport, volume, seek, waveform, sleep timer, and scrobbling.

let currentTrackIdForWaveform = null;

const DONATION_PROMPT_EVERY = 10;

const DONATION_PLAY_COUNT_KEY = 'donation-prompt-play-count';

function showDonationPrompt() {
    if (!donationPromptSettings.isEnabled()) return;
    let container = document.getElementById('support-notifications');
    if (!container) {
        container = document.createElement('div');
        container.id = 'support-notifications';
        document.body.appendChild(container);
    }
    const el = document.createElement('div');
    el.className = 'support-banner donation-prompt';
    el.innerHTML = `
        <strong>Enjoying Monochrome?</strong>
        <p>It Has No Ads and Runs on Donations.</p>
        <div class="support-banner-actions">
            <button type="button" class="btn-secondary" data-action="dismiss">Not Now</button>
            <button type="button" class="btn-primary" data-action="donate">Donate</button>
        </div>
    `;
    el.querySelector('[data-action="dismiss"]').onclick = () => el.remove();
    el.querySelector('[data-action="donate"]').onclick = () => {
        el.remove();
        navigate('/donate');
    };
    container.appendChild(el);
}

function countPlayForDonationPrompt() {
    if (!donationPromptSettings.isEnabled()) return;
    let count = 0;
    try {
        count = parseInt(localStorage.getItem(DONATION_PLAY_COUNT_KEY), 10) || 0;
    } catch {}
    count++;
    if (count >= DONATION_PROMPT_EVERY) {
        count = 0;
        showDonationPrompt();
    }
    try {
        localStorage.setItem(DONATION_PLAY_COUNT_KEY, String(count));
    } catch {}
}

const playPauseBtn = document.querySelector('.now-playing-bar .play-pause-btn');

const nextBtn = document.getElementById('next-btn');

const prevBtn = document.getElementById('prev-btn');

const shuffleBtn = document.getElementById('shuffle-btn');

const repeatBtn = document.getElementById('repeat-btn');

const homeStartRadioBtn = document.getElementById('home-start-infinite-radio-btn');

const _volumeBar = document.getElementById('volume-bar');

const volumeFill = document.getElementById('volume-fill');

const volumeBtn = document.getElementById('volume-btn');

const volumeTooltips = document.querySelectorAll('.volume-tooltip');

const updateVolumeUI = () => {
    const activeEl = Player.instance.activeElement;
    const { muted } = activeEl;
    const volume = Player.instance.userVolume;
    volumeBtn.innerHTML = muted || volume === 0 ? SVG_MUTE(20) : SVG_VOLUME(20);
    const effectiveVolume = muted ? 0 : volume * 100;
    const roundedVolume = Math.round(effectiveVolume);
    updateSliderValue(_volumeBar, effectiveVolume, 100, `${roundedVolume}%`);
    const muteLabel = muted ? 'Unmute' : 'Mute';
    volumeBtn.setAttribute('aria-label', muteLabel);
    volumeBtn.dataset.tooltip = muteLabel;
    volumeFill.style.setProperty('--volume-level', `${effectiveVolume}%`);
    volumeFill.style.width = `${effectiveVolume}%`;
    volumeTooltips.forEach((tooltip) => {
        tooltip.textContent = `${roundedVolume}%`;
    });
};

export async function initializePlayerEvents(player, audioPlayer, scrobbler, ui) {
    if (homeStartRadioBtn) {
        homeStartRadioBtn.addEventListener('click', async () => {
            await player.enableRadio();
        });
    }

    let historyLoggedTrackId = null;

    const { listeningTracker } = await import('../listening-tracker.js');

    let _previousTrackId = null;
    let _trackPlayStartTime = null;

    const retryStream = (element, reason) => {
        if (!player.currentTrack) return;
        const failedSrc = element.currentSrc || element.src;
        if (failedSrc && !retryStream.checkingSession && Date.now() - (retryStream.lastRenew || 0) > 60000) {
            retryStream.checkingSession = true;
            void isPlaybackSessionRejected(failedSrc)
                .then((rejected) => {
                    if (!rejected) return failStream(element, reason);
                    clearPlaybackSession();
                    retryStream.lastRenew = Date.now();
                    console.warn(`${reason}: playback session rejected, renewing`);
                    player.playTrackFromQueue(element.currentTime || 0);
                })
                .finally(() => {
                    retryStream.checkingSession = false;
                });
            return;
        }
        failStream(element, reason);
    };

    const failStream = (element, reason) => {
        if (player.recoverMidPlay(element, reason)) return;
        if (player.failover(element, reason)) return;
        const failed = player.currentStreamInfo;
        const key = failed?.listenId || element.currentSrc || element.src || player.currentTrack?.id;
        if (failStream.lastKey === key) return;
        failStream.lastKey = key;
        console.warn(`${reason}, giving up`);
        element.pause();
        player.setLoadingState(false);
        player.reportUnavailable(player.currentTrack, new Error(reason), { duringPlayback: true });
    };

    const STALL_TIMEOUT_MS = 12000;

    const setupMediaListeners = (element) => {
        let stallTimer = null;
        const clearStall = () => {
            clearTimeout(stallTimer);
            stallTimer = null;
        };
        const armStall = () => {
            if (stallTimer || player.activeElement !== element || element.paused) return;
            const stalledAt = element.currentTime;
            stallTimer = setTimeout(() => {
                stallTimer = null;
                if (player.activeElement !== element || element.paused || !element.src) return;
                if (element.readyState >= 3 || element.currentTime !== stalledAt) return;
                retryStream(element, 'Stream stalled');
            }, STALL_TIMEOUT_MS);
        };
        element.addEventListener('waiting', armStall);
        element.addEventListener('stalled', armStall);
        element.addEventListener('playing', clearStall);
        element.addEventListener('pause', clearStall);
        element.addEventListener('emptied', clearStall);
        element.addEventListener('timeupdate', () => {
            if (stallTimer && element.readyState >= 3) clearStall();
        });

        element.addEventListener('loadstart', () => {
            if (player.activeElement === element) {
                historyLoggedTrackId = null;
            }
        });

        element.addEventListener('play', async () => {
            if (player.activeElement !== element) return;

            if (!audioContextManager.isReady()) {
                audioContextManager.init(element);
            }
            await audioContextManager.resume();

            if (player.currentTrack) {
                const currentId = player.currentTrack.id;
                if (currentId !== _previousTrackId) {
                    if (_previousTrackId !== null) {
                        const prevSignal = listeningTracker.getSessionSignals();
                        const prevPlayTime = prevSignal.accumulatedPlayTime || 0;
                        const prevDuration = prevSignal.trackDuration || 0;
                        listeningTracker.onSkip();
                        const prevTrack =
                            player.getCurrentQueue()[player.currentQueueIndex - 1] ||
                            player.getCurrentQueue().find((t) => t.id === _previousTrackId);
                        if (prevTrack && prevPlayTime > 0) {
                            listeningTracker.updateArtistAffinity(prevTrack, prevPlayTime, prevDuration, true);
                        }
                        listeningTracker.forceFlush();
                    }
                    _previousTrackId = currentId;
                    listeningTracker.onTrackStart(player.currentTrack);
                    _trackPlayStartTime = Date.now();
                    countPlayForDonationPrompt();
                }

                if (scrobbler.isAuthenticated()) {
                    scrobbler.updateNowPlaying(player.currentTrack);
                }

                await updateWaveform();
            }

            player.renderPlayState();
            player.updateMediaSessionPlaybackState();
            player.updateMediaSessionPositionState();
            if (player.currentTrack) {
                setPlayingTitle(`${getTrackTitle(player.currentTrack)} • ${getTrackArtists(player.currentTrack)}`);
            }
        });

        element.addEventListener('playing', () => {
            if (player.activeElement !== element) return;
            player.updateMediaSessionPlaybackState();
            player.updateMediaSessionPositionState();
        });

        element.addEventListener('pause', () => {
            if (player.activeElement !== element) return;
            setPlayingTitle('');
            player.renderPlayState();
            player.updateMediaSessionPlaybackState();
            player.updateMediaSessionPositionState();
        });

        element.addEventListener('ended', () => {
            if (player.activeElement !== element) return;
            if (player._crossfadingTrack) return;
            const elapsedPlayTime = listeningTracker.getSessionSignals().accumulatedPlayTime || 0;
            const trackDur = listeningTracker.getSessionSignals().trackDuration || 0;
            listeningTracker.onTrackEnd();
            if (player.currentTrack) {
                const effectivePlayTime = elapsedPlayTime || (Date.now() - _trackPlayStartTime) / 1000;
                listeningTracker.updateArtistAffinity(player.currentTrack, effectivePlayTime, trackDur, false);
            }
            listeningTracker.forceFlush();
            _previousTrackId = null;
            if (player.consumeSleepAtTrackEnd()) return;
            void player.playNext(0, { preserveGestureToken: true });
        });

        element.addEventListener('timeupdate', async () => {
            if (player.activeElement !== element) return;
            if (player.isLoadingTrack) return;

            const { currentTime, duration } = element;
            if (duration > 0 && Number.isFinite(duration)) {
                const progressFill = document.getElementById('progress-fill');
                const currentTimeEl = document.getElementById('current-time');
                progressFill.style.width = `${(currentTime / duration) * 100}%`;
                currentTimeEl.textContent = formatTime(currentTime);
                updateSliderValue(progressFill.parentElement, currentTime, duration, formatTime(currentTime));

                const removeSilence = silenceRemovalSettings.isEnabled();
                const crossfadeEnabled = crossfadeSettings.isEnabled();
                if (duration && (removeSilence || crossfadeEnabled) && !player.isLoopingSection()) {
                    const {
                        leadingSilenceSeconds = 0,
                        trailingSilenceStartTime = duration,
                        hasTrailingSilence = false,
                    } = player.currentSilenceBoundaries || {};
                    const crossfadeDurationSeconds = crossfadeSettings.getDuration();
                    const crossfadeEndTime = removeSilence && hasTrailingSilence ? trailingSilenceStartTime : duration;
                    const crossfadeStartTime = Math.max(0, crossfadeEndTime - crossfadeDurationSeconds);
                    const crossfadeTriggerTime = Math.max(
                        0,
                        crossfadeStartTime - (removeSilence ? player.getNextCrossfadeLeadingSilenceSeconds() : 0)
                    );

                    if (
                        removeSilence &&
                        leadingSilenceSeconds > 0.5 &&
                        currentTime < leadingSilenceSeconds &&
                        !player._skippedLeadingSilence
                    ) {
                        player._skippedLeadingSilence = true;
                        element.currentTime = leadingSilenceSeconds;
                    }

                    if (
                        crossfadeEnabled &&
                        !player.hasStudioStages() &&
                        currentTime >= crossfadeTriggerTime &&
                        !player._crossfadingTrack &&
                        !player._crossfadeUnavailable
                    ) {
                        player._crossfadingTrack = true;
                        void player
                            .crossfadeToNext(crossfadeDurationSeconds, {
                                removeSilence,
                                fadeStartTime: crossfadeStartTime,
                            })
                            .then((crossfaded) => {
                                if (!crossfaded) {
                                    player._crossfadingTrack = false;
                                    player._crossfadeUnavailable = true;
                                    if (element.ended) {
                                        void player.playNext(0, { preserveGestureToken: true });
                                    }
                                }
                            });
                    } else if (
                        removeSilence &&
                        hasTrailingSilence &&
                        currentTime >= trailingSilenceStartTime &&
                        !player._crossfadingTrack
                    ) {
                        player._crossfadingTrack = true;
                        void player.playNext(0, { preserveGestureToken: true });
                    }
                }

                listeningTracker.onTimeUpdate(currentTime, duration);
            }

            // Log history outside the duration gate: streams with unknown
            // duration (NaN/Infinity) would otherwise never reach Recent.
            if (currentTime >= 10 && player.currentTrack && player.currentTrack.id !== historyLoggedTrackId) {
                historyLoggedTrackId = player.currentTrack.id;
                const historyEntry = await db.addToHistory(player.currentTrack);
                // Files on this device mean nothing on the person's other devices
                if (!player.currentTrack.isLocal) await syncManager.syncHistoryItem(historyEntry);

                if (window.location.hash === '#recent') {
                    ui.renderRecentPage();
                }
            }
        });

        element.addEventListener('loadedmetadata', () => {
            if (player.activeElement !== element) return;
            player.syncDurationUI(element);
            if (Number.isFinite(element.duration) && element.duration > 0) {
                updateSliderValue(
                    document.getElementById('progress-bar'),
                    element.currentTime,
                    element.duration,
                    formatTime(element.currentTime)
                );
            }
            player.updateMediaSessionPositionState();
        });

        element.addEventListener('error', (e) => {
            if (player.activeElement !== element) return;

            if (!element.src) return;

            const error = element.error;
            let errorMsg = 'Unknown error';
            if (error) {
                switch (error.code) {
                    case 1:
                        errorMsg = 'Playback aborted';
                        break;
                    case 2:
                        errorMsg = 'Network error';
                        break;
                    case 3:
                        errorMsg = 'Decoding error';
                        break;
                    case 4:
                        errorMsg = 'Source not supported';
                        break;
                }
                if (error.message) errorMsg += `: ${error.message}`;
            }

            console.error(`Media playback error (${element.id}):`, errorMsg, e);
            player.setLoadingState(false);

            if (player.currentTrack && error && (error.code === 2 || error.code === 4)) {
                retryStream(element, 'Stream failed');
            }
        });

        element.addEventListener('volumechange', () => {
            if (player.activeElement === element) {
                updateVolumeUI();
            }
        });
    };

    window.addEventListener('volume-change', updateVolumeUI);

    (player.audioElements || [audioPlayer]).forEach(setupMediaListeners);
    if (player.video) {
        setupMediaListeners(player.video);
    }

    playPauseBtn.addEventListener('click', async () => {
        await hapticMedium();
        player.handlePlayPause();
    });
    nextBtn.addEventListener('click', async () => {
        await hapticMedium();
        player.playNext();
    });
    prevBtn.addEventListener('click', async () => {
        await hapticMedium();
        player.playPrev();
    });

    shuffleBtn.addEventListener('click', async () => {
        await hapticLight();
        player.toggleShuffle();
        shuffleBtn.classList.toggle('active', player.shuffleActive);
        if (window.renderQueueFunction) await window.renderQueueFunction();
    });

    repeatBtn.addEventListener('click', async () => {
        await hapticLight();
        const mode = await player.toggleRepeat();
        repeatBtn.classList.toggle('active', mode !== REPEAT_MODE.OFF);
        repeatBtn.classList.toggle('repeat-one', mode === REPEAT_MODE.ONE);
        const repeatLabel =
            mode === REPEAT_MODE.OFF ? 'Repeat' : mode === REPEAT_MODE.ALL ? 'Repeat Queue' : 'Repeat Track';
        repeatBtn.dataset.tooltip = repeatLabel;
        repeatBtn.setAttribute('aria-label', repeatLabel);
    });

    window.addEventListener('radio-state-changed', (e) => {
        if (e.detail && e.detail.enabled) {
            showNotification('Infinite Radio Is On');
        }
    });

    ['sleep-timer-btn', 'fs-sleep-timer-btn'].forEach((id) => {
        document.getElementById(id)?.addEventListener('click', () => showSleepTimerModal(player));
    });

    // Render SoundCloud's supplied PNG directly. It is a black waveform on a
    // transparent background, so CSS only needs to invert it for the dark UI.
    let waveformResizeObserver = null;

    const clearWaveformGeometry = (progressBar, playerControls) => {
        waveformResizeObserver?.disconnect();
        waveformResizeObserver = null;
        if (progressBar) {
            progressBar.style.webkitMaskImage = '';
            progressBar.style.maskImage = '';
            progressBar.style.removeProperty('--waveform-mask-image');
            progressBar.style.removeProperty('--waveform-mask-width');
            progressBar.style.removeProperty('--waveform-geometry-width');
            progressBar.querySelectorAll('.waveform-image, .waveform-geometry').forEach((element) => element.remove());
            progressBar.classList.remove('has-waveform', 'waveform-loaded');
        }
        if (playerControls) playerControls.classList.remove('waveform-loaded');
    };

    const applyWaveformImage = (progressBar, pngUrl, targetTrackId) => {
        if (!pngUrl || !player.currentTrack || player.currentTrack.id !== targetTrackId) return false;
        const progressFill = progressBar.querySelector('.progress-fill');
        if (!progressFill) return false;

        progressBar.querySelectorAll('.waveform-image, .waveform-geometry').forEach((element) => element.remove());
        const createImage = (className) => {
            const image = document.createElement('span');
            image.className = `waveform-image ${className}`;
            // The picture is a plate with the bars cut out, so the mask keeps only the cut-out part
            image.style.maskImage = `linear-gradient(#000 0 0), url("${pngUrl}")`;
            image.setAttribute('aria-hidden', 'true');
            return image;
        };

        const unplayedImage = createImage('waveform-unplayed');
        const playedImage = createImage('waveform-played');
        progressBar.insertBefore(unplayedImage, progressFill);
        progressFill.appendChild(playedImage);

        // The played image lives inside the percentage-width progress fill. Give
        // both copies the seekbar's fixed pixel width so the fill only clips the
        // image instead of continuously rescaling it as playback advances.
        const syncWaveformWidth = () => {
            const geometryWidth = Math.max(1, Math.round(progressBar.getBoundingClientRect().width));
            progressBar.style.setProperty('--waveform-geometry-width', `${geometryWidth}px`);
            unplayedImage.style.width = `${geometryWidth}px`;
            playedImage.style.width = `${geometryWidth}px`;
        };
        syncWaveformWidth();
        if (typeof ResizeObserver !== 'undefined') {
            waveformResizeObserver?.disconnect();
            waveformResizeObserver = new ResizeObserver(syncWaveformWidth);
            waveformResizeObserver.observe(progressBar);
        }
        return true;
    };

    const waveformSourceUrl = (info) => {
        if (info?.listenId && info.sourceUrl) {
            const u = new URL(info.sourceUrl);
            u.searchParams.set('q', 'low');
            u.searchParams.delete('n');
            return withPlaybackSession(u.toString());
        }
        return info?.url || player.activeElement?.currentSrc || null;
    };

    const updateWaveform = async () => {
        const progressBar = document.getElementById('progress-bar');
        const playerControls = document.querySelector('.now-playing-bar');

        const isTracker =
            player.currentTrack &&
            (player.currentTrack.isTracker ||
                (player.currentTrack.id && String(player.currentTrack.id).startsWith('tracker-')));
        const showWaveform = waveformSettings.isEnabled();
        const needsWaveformTiming = silenceRemovalSettings.isEnabled() || crossfadeSettings.isEnabled();

        if ((!showWaveform && !needsWaveformTiming) || !player.currentTrack || isTracker) {
            clearWaveformGeometry(progressBar, playerControls);
            currentTrackIdForWaveform = null;
            return;
        }

        if (progressBar) {
            const targetTrackId = player.currentTrack.id;
            if (currentTrackIdForWaveform !== targetTrackId) {
                clearWaveformGeometry(progressBar, playerControls);
                currentTrackIdForWaveform = targetTrackId;
            }
            if (showWaveform) {
                progressBar.classList.add('has-waveform');
            } else {
                clearWaveformGeometry(progressBar, playerControls);
                currentTrackIdForWaveform = targetTrackId;
            }

            try {
                const waveformObj =
                    player.currentStreamInfo?.waveform ||
                    player.currentWaveform ||
                    player.currentTrack?.waveform ||
                    null;
                let waveData = await waveformGenerator.loadWaveformData(waveformObj, targetTrackId);
                if (!waveData?.samples?.length && !waveData?.pngUrl && showWaveform) {
                    waveData = await waveformGenerator.generateWaveformData(
                        waveformSourceUrl(player.currentStreamInfo),
                        targetTrackId,
                        player.currentTrack.duration || null
                    );
                }
                let samples = waveData?.samples || null;
                if (!samples?.length && waveData?.pngUrl) {
                    samples = await waveformGenerator.loadWaveformPngSamples(waveData.pngUrl);
                }

                if (player.currentTrack && player.currentTrack.id === targetTrackId) {
                    if (samples?.length) {
                        player.currentSilenceBoundaries = waveformGenerator.getSilenceBoundaries(
                            samples,
                            waveData?.durationSeconds ||
                                player.currentTrack.duration ||
                                player.activeElement?.duration ||
                                0,
                            5,
                            crossfadeSettings.getDuration()
                        );
                    }

                    const geometryApplied = showWaveform
                        ? applyWaveformImage(progressBar, waveData?.pngUrl, targetTrackId)
                        : false;

                    if (geometryApplied) {
                        progressBar.classList.add('waveform-loaded');
                        if (playerControls) playerControls.classList.add('waveform-loaded');
                    }
                }
            } catch (e) {
                console.error('Failed to load waveform:', e);
            }
        }
    };

    window.addEventListener('waveform-update', async () => {
        await updateWaveform();
    });

    window.addEventListener('waveform-toggle', async (e) => {
        if (!e.detail.enabled) {
            const progressBar = document.getElementById('progress-bar');
            const playerControls = document.querySelector('.now-playing-bar');
            clearWaveformGeometry(progressBar, playerControls);
        }
        await updateWaveform();
    });

    if (volumeBtn) {
        volumeBtn.addEventListener('click', () => {
            const activeEl = player.activeElement;
            activeEl.muted = !activeEl.muted;
            localStorage.setItem('muted', activeEl.muted);

            const inactiveEl = player.currentTrack?.type === 'video' ? player.audio : player.video;
            if (inactiveEl) inactiveEl.muted = activeEl.muted;

            updateVolumeUI();
        });
    }
    const isMuted = localStorage.getItem('muted') === 'true';
    audioPlayer.muted = isMuted;
    if (player.video) player.video.muted = isMuted;
    updateVolumeUI();

    initializeSmoothSliders(player);
}

function initializeSmoothSliders(player) {
    const progressBar = document.getElementById('progress-bar');
    const progressFill = document.getElementById('progress-fill');
    const currentTimeEl = document.getElementById('current-time');
    const volumeBar = document.getElementById('volume-bar');
    const volumeBtn = document.getElementById('volume-btn');

    let isSeeking = false;
    let wasPlaying = false;
    let isAdjustingVolume = false;
    let lastSeekPosition = 0;
    let suppressNextSeekClick = false;

    const positionOn = (bar, { clientX }) => {
        const rect = bar.getBoundingClientRect();
        return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    };

    const previewSeek = (position) => {
        lastSeekPosition = position;
        const { duration } = player.activeElement;
        if (isNaN(duration)) return;
        progressFill.style.width = `${position * 100}%`;
        if (currentTimeEl) currentTimeEl.textContent = formatTime(position * duration);
    };

    const startSeek = (pointer) => {
        const activeEl = player.activeElement;
        isSeeking = true;
        wasPlaying = !activeEl.paused;
        if (wasPlaying) activeEl.pause();
        previewSeek(positionOn(progressBar, pointer));
    };

    const unmute = () => {
        if (!player.activeElement.muted) return;
        player.activeElement.muted = false;
        localStorage.setItem('muted', false);
        const inactiveEl = player.currentTrack?.type === 'video' ? player.audio : player.video;
        if (inactiveEl) inactiveEl.muted = false;
    };

    const showVolume = (level) => {
        player.setVolume(level);
        updateVolumeUI();
        volumeBar.style.setProperty('--volume-level', `${level * 100}%`);
    };

    const dragVolume = (pointer) => {
        unmute();
        showVolume(positionOn(volumeBar, pointer));
    };

    const moveDrag = (pointer) => {
        if (isSeeking) previewSeek(positionOn(progressBar, pointer));
        if (isAdjustingVolume) dragVolume(pointer);
    };

    const endDrag = () => {
        if (isSeeking) {
            const { duration } = player.activeElement;
            if (!isNaN(duration)) void player.seekTo(lastSeekPosition * duration, { resume: wasPlaying });
            isSeeking = false;
            suppressNextSeekClick = true;
        }
        isAdjustingVolume = false;
    };

    const scrollVolume = (e) => {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.05 : 0.05;
        if (delta > 0) unmute();
        showVolume(Math.max(0, Math.min(1, player.userVolume + delta)));
    };

    progressBar.addEventListener('mousedown', startSeek);
    progressBar.addEventListener('touchstart', (e) => {
        e.preventDefault();
        startSeek(e.touches[0]);
    });

    // Hover tooltip showing the time under the pointer. Dragging already shows it beside the bar.
    const seekTooltip = document.getElementById('seek-tooltip');
    progressBar.addEventListener('mousemove', (e) => {
        if (isSeeking) return;
        const duration = player.activeElement.duration;
        if (!Number.isFinite(duration) || duration <= 0) return;
        seekTooltip.textContent = formatTime(positionOn(progressBar, e) * duration);
        seekTooltip.style.left = `${e.clientX - progressBar.getBoundingClientRect().left}px`;
        seekTooltip.style.opacity = '1';
    });
    progressBar.addEventListener('mouseleave', () => {
        seekTooltip.style.opacity = '0';
    });

    document.addEventListener('mousemove', moveDrag);
    document.addEventListener('touchmove', (e) => moveDrag(e.touches[0]));
    document.addEventListener('mouseup', endDrag);
    document.addEventListener('touchend', endDrag);

    progressBar.addEventListener('click', (e) => {
        if (suppressNextSeekClick) {
            suppressNextSeekClick = false;
            return;
        }
        if (isSeeking) return;
        const position = positionOn(progressBar, e);
        const { duration } = player.activeElement;
        if (duration > 0 && duration !== Infinity) {
            void player.seekTo(position * duration);
        } else if (player.currentTrack?.duration) {
            progressFill.style.width = `${position * 100}%`;
            player.playTrackFromQueue(position * player.currentTrack.duration);
        }
    });

    volumeBar.addEventListener('mousedown', (e) => {
        isAdjustingVolume = true;
        dragVolume(e);
    });
    volumeBar.addEventListener('touchstart', (e) => {
        e.preventDefault();
        isAdjustingVolume = true;
        dragVolume(e.touches[0]);
    });
    volumeBar.addEventListener('wheel', scrollVolume, { passive: false });
    volumeBtn?.addEventListener('wheel', scrollVolume, { passive: false });
    bindSliderKeys(volumeBar, 5, (value) => {
        unmute();
        showVolume(value / 100);
    });
    bindSliderKeys(progressBar, 5, (value) => {
        const { duration } = player.activeElement;
        if (!Number.isFinite(duration) || duration <= 0) return;
        const time = Math.min(value, duration);
        updateSliderValue(progressBar, time, duration, formatTime(time));
        void player.seekTo(time);
    });
}

const SLEEP_PRESETS = [
    [15, '15 Min'],
    [30, '30 Min'],
    [45, '45 Min'],
    [60, '1 Hour'],
    [90, '1.5 Hours'],
    [120, '2 Hours'],
];

function formatMinutes(m) {
    return m % 60 === 0 ? formatCount(m / 60, 'Hour') : formatCount(m, 'Minute');
}

let sleepModalBound = false;

function showSleepTimerModal(player) {
    const modal = document.getElementById('sleep-timer-modal');
    if (!modal) return;
    const grid = modal.querySelector('.sleep-presets');
    const status = modal.querySelector('.sleep-status');
    const statusTime = modal.querySelector('.sleep-status-time');
    const custom = document.getElementById('custom-minutes');

    if (!grid.childElementCount) {
        grid.innerHTML =
            SLEEP_PRESETS.map(
                ([m, l]) => `<button type="button" class="filter-chip" data-minutes="${m}">${l}</button>`
            ).join('') + '<button type="button" class="filter-chip" data-minutes="track">End of This Track</button>';
    }

    const render = () => {
        const active = player.isSleepTimerActive();
        status.hidden = !active;
        if (!active) return;
        if (player.sleepTimer === 'track') {
            statusTime.textContent = 'After This Track';
        } else {
            const r = player.getSleepTimerRemaining() || 0;
            const h = Math.floor(r / 3600);
            const m = Math.floor((r % 3600) / 60);
            const s = r % 60;
            statusTime.textContent = `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s).padStart(2, '0')}`;
        }
        modal.querySelector('#sleep-extend-btn').hidden = player.sleepTimer === 'track';
    };

    if (!sleepModalBound) {
        sleepModalBound = true;
        const close = () => modal.classList.remove('active');
        const start = (minutes) => {
            player.setSleepTimer(minutes);
            showNotification(
                minutes === 'track'
                    ? 'Playback Will Stop After This Track'
                    : `Playback Will Stop in ${formatMinutes(minutes)}`
            );
            close();
        };
        modal.addEventListener('click', (e) => {
            const chip = e.target.closest('[data-minutes]');
            if (chip) {
                const v = chip.dataset.minutes;
                start(v === 'track' ? 'track' : parseInt(v, 10));
                return;
            }
            const id = e.target.closest('button')?.id;
            if (id === 'custom-timer-btn') {
                const m = parseInt(custom.value, 10);
                if (!m || m < 1 || m > 720) {
                    custom.focus();
                    custom.setAttribute('aria-invalid', 'true');
                    return;
                }
                custom.value = '';
                start(m);
            } else if (id === 'sleep-off-btn') {
                player.clearSleepTimer();
                showNotification('Sleep Timer Is Off');
                close();
            } else if (id === 'sleep-extend-btn') {
                player.extendSleepTimer(15);
                render();
            } else if (id === 'cancel-sleep-timer' || e.target.classList.contains('modal-overlay')) {
                close();
            }
        });
        custom.addEventListener('input', () => custom.removeAttribute('aria-invalid'));
        custom.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') document.getElementById('custom-timer-btn').click();
        });
        document.addEventListener('sleeptimer:tick', () => {
            if (modal.classList.contains('active')) render();
        });
    }

    render();
    modal.classList.add('active');
}
