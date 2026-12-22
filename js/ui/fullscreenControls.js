import { SVG_EYE, SVG_EYE_OFF, SVG_REPEAT_ONE, SVG_REPEAT, SVG_MUTE, SVG_VOLUME } from '../icons.js';
import { sidePanelManager } from '../side-panel.js';
import { navigate } from '../navigation.js';
import { visualizerSettings } from '../storage.js';
import { formatTime } from '../duration.js';
import { REPEAT_MODE } from '../repeatMode.js';
import { bindSliderKeys, updateSliderValue } from './components/slider.ts';

export const setFullscreenUIToggleIcon = (button, visualizerOnlyMode) => {
    if (!button) return;
    button.innerHTML = visualizerOnlyMode ? SVG_EYE(24) : SVG_EYE_OFF(24);
};

const isMobileFullscreenViewport = () => window.matchMedia('(max-width: 768px)').matches;

/** Buttons, gestures, and auto-hide of the full screen player. */
export const fullscreenControls = {
    setupUIToggleButton(overlay) {
        const toggleBtn = document.getElementById('toggle-ui-btn');
        if (!toggleBtn) return;

        const updateToggleButtonIcon = () => {
            const visualizerOnlyMode =
                overlay.classList.contains('ui-hidden') && overlay.classList.contains('visualizer-active');
            setFullscreenUIToggleIcon(toggleBtn, visualizerOnlyMode);
        };

        let isUIHidden = overlay.classList.contains('ui-hidden');
        toggleBtn.classList.toggle('active', isUIHidden);
        const initialUiLabel = isUIHidden ? 'Show Controls' : 'Hide Controls';
        toggleBtn.dataset.tooltip = initialUiLabel;
        toggleBtn.setAttribute('aria-label', initialUiLabel);
        updateToggleButtonIcon();

        // Show button
        const showButton = () => {
            toggleBtn.classList.add('visible');
        };

        // Hide button
        const hideButton = () => {
            toggleBtn.classList.remove('visible');
        };

        // Initial state: hide button if UI is hidden
        if (isUIHidden) {
            hideButton();
        } else {
            showButton();
        }

        const toggleUI = async (e) => {
            if (e) e.stopPropagation();
            if (!overlay.classList.contains('visualizer-active')) {
                const isVideoTrack = this.player?.currentTrack?.type === 'video';
                if (isVideoTrack) {
                    overlay.classList.remove('ui-hidden');
                    isUIHidden = false;
                    toggleBtn.classList.remove('active');
                    toggleBtn.dataset.tooltip = 'Hide Controls';
                    toggleBtn.setAttribute('aria-label', 'Hide Controls');
                    updateToggleButtonIcon();
                    showButton();
                    return;
                }

                this.fullscreenVisualizerSuppressed = false;
                await this.refreshFullscreenVisualizerState(this.player?.activeElement);

                if (!overlay.classList.contains('visualizer-active')) {
                    overlay.classList.remove('ui-hidden');
                    isUIHidden = false;
                    toggleBtn.classList.remove('active');
                    toggleBtn.dataset.tooltip = 'Hide Controls';
                    toggleBtn.setAttribute('aria-label', 'Hide Controls');
                    updateToggleButtonIcon();
                    showButton();
                    return;
                }
            }
            isUIHidden = !isUIHidden;
            overlay.classList.toggle('ui-hidden', isUIHidden);
            toggleBtn.classList.toggle('active', isUIHidden);
            const uiLabel = isUIHidden ? 'Show Controls' : 'Hide Controls';
            toggleBtn.dataset.tooltip = uiLabel;
            toggleBtn.setAttribute('aria-label', uiLabel);
            updateToggleButtonIcon();

            if (isUIHidden) {
                showButton();
            } else {
                showButton();
            }
        };

        const handleMouseMove = (e) => {
            if (!isUIHidden) return;
            const btnRect = toggleBtn.getBoundingClientRect();
            const nearBtn = e.clientY < 100 && Math.abs(e.clientX - (btnRect.left + btnRect.width / 2)) < 150;
            if (nearBtn) {
                showButton();
            } else {
                hideButton();
            }
        };

        // Add event listeners
        toggleBtn.addEventListener('click', toggleUI);
        overlay.addEventListener('mousemove', handleMouseMove);
        overlay.addEventListener('mouseleave', () => {
            if (isUIHidden) {
                hideButton();
            }
        });

        // Store cleanup function
        this.uiToggleCleanup = () => {
            toggleBtn.removeEventListener('click', toggleUI);
            overlay.removeEventListener('mousemove', handleMouseMove);
        };
    },

    setupControlsAutoHide(overlay) {
        if (this.controlsIdleCleanup) this.controlsIdleCleanup();
        overlay.classList.remove('controls-idle');

        this.controlsIdleCleanup = () => {
            overlay.classList.remove('controls-idle');
        };
    },

    setupFullscreenSidePanelSync(overlay) {
        if (this.fullscreenSidePanelSyncCleanup) {
            this.fullscreenSidePanelSyncCleanup();
        }

        const syncState = () => {
            overlay.classList.toggle('queue-panel-active', sidePanelManager.isActive('queue'));
        };

        const handleChange = () => syncState();
        window.addEventListener('side-panel-changed', handleChange);
        syncState();

        this.fullscreenSidePanelSyncCleanup = () => {
            window.removeEventListener('side-panel-changed', handleChange);
            overlay.classList.remove('queue-panel-active');
        };
    },

    setupFullscreenDismissHandle(overlay) {
        if (this.fullscreenDismissHandleCleanup) {
            this.fullscreenDismissHandleCleanup();
            this.fullscreenDismissHandleCleanup = null;
        }

        const handle = document.getElementById('fullscreen-dismiss-handle');
        if (!handle) return;

        let activePointerId = null;
        let startY = 0;
        let startX = 0;
        let lastY = 0;
        let lastTimestamp = 0;
        let velocityY = 0;
        let hasDragged = false;

        const resetDragState = () => {
            activePointerId = null;
            hasDragged = false;
            overlay.classList.remove('fullscreen-dragging');
            overlay.style.removeProperty('--fullscreen-drag-offset');
            overlay.style.removeProperty('--fullscreen-drag-progress');
        };

        const onPointerDown = (event) => {
            if (!isMobileFullscreenViewport()) return;

            activePointerId = event.pointerId;
            startY = event.clientY;
            startX = event.clientX;
            lastY = event.clientY;
            lastTimestamp = event.timeStamp;
            velocityY = 0;
            hasDragged = false;
            overlay.classList.add('fullscreen-dragging');
            handle.setPointerCapture(event.pointerId);
        };

        const onPointerMove = (event) => {
            if (event.pointerId !== activePointerId) return;

            const deltaY = Math.max(0, event.clientY - startY);
            const deltaX = Math.abs(event.clientX - startX);

            if (!hasDragged && deltaX > deltaY) {
                resetDragState();
                return;
            }

            hasDragged = true;
            event.preventDefault();

            const elapsed = Math.max(1, event.timeStamp - lastTimestamp);
            velocityY = (event.clientY - lastY) / elapsed;
            lastY = event.clientY;
            lastTimestamp = event.timeStamp;

            const progress = Math.min(deltaY / Math.max(window.innerHeight * 0.32, 1), 1);
            overlay.style.setProperty('--fullscreen-drag-offset', `${deltaY}px`);
            overlay.style.setProperty('--fullscreen-drag-progress', progress.toFixed(3));
        };

        const onPointerEnd = async (event) => {
            if (event.pointerId !== activePointerId) return;

            const deltaY = Math.max(0, event.clientY - startY);
            const shouldDismiss = hasDragged && (deltaY > 96 || velocityY > 0.55);

            if (handle.hasPointerCapture(event.pointerId)) {
                handle.releasePointerCapture(event.pointerId);
            }

            if (shouldDismiss) {
                await this.dismissFullscreenCover();
                return;
            }

            resetDragState();
        };

        const onClick = async (event) => {
            if (!isMobileFullscreenViewport() || hasDragged) return;
            event.preventDefault();
            await this.dismissFullscreenCover();
        };

        handle.addEventListener('pointerdown', onPointerDown);
        handle.addEventListener('pointermove', onPointerMove);
        handle.addEventListener('pointerup', onPointerEnd);
        handle.addEventListener('pointercancel', onPointerEnd);
        handle.addEventListener('click', onClick);

        this.fullscreenDismissHandleCleanup = () => {
            handle.removeEventListener('pointerdown', onPointerDown);
            handle.removeEventListener('pointermove', onPointerMove);
            handle.removeEventListener('pointerup', onPointerEnd);
            handle.removeEventListener('pointercancel', onPointerEnd);
            handle.removeEventListener('click', onClick);
            overlay.classList.remove('fullscreen-dragging');
            overlay.style.removeProperty('--fullscreen-drag-offset');
            overlay.style.removeProperty('--fullscreen-drag-progress');
        };
    },

    setupFullscreenLyricsToggle(overlay) {
        if (this.fullscreenLyricsToggleCleanup) {
            this.fullscreenLyricsToggleCleanup();
            this.fullscreenLyricsToggleCleanup = null;
        }

        const toggleButtons = [document.getElementById('toggle-fullscreen-lyrics-btn')].filter(Boolean);
        if (toggleButtons.length === 0) return;

        const handleToggle = (event) => {
            event.preventDefault();
            event.stopPropagation();
            this.toggleFullscreenLyrics(overlay);
        };

        toggleButtons.forEach((toggleBtn) => toggleBtn.addEventListener('click', handleToggle));
        this.updateFullscreenLyricsVisibility(overlay);

        this.fullscreenLyricsToggleCleanup = () => {
            toggleButtons.forEach((toggleBtn) => toggleBtn.removeEventListener('click', handleToggle));
        };
    },

    setupFullscreenControls() {
        const playBtn = document.getElementById('fs-play-pause-btn');
        const prevBtn = document.getElementById('fs-prev-btn');
        const nextBtn = document.getElementById('fs-next-btn');
        const shuffleBtn = document.getElementById('fs-shuffle-btn');
        const repeatBtn = document.getElementById('fs-repeat-btn');
        const visualizerBtn = document.getElementById('fs-visualizer-btn');
        const progressBar = document.getElementById('fs-progress-bar');
        const seekTooltip = document.getElementById('fs-seek-tooltip');
        const progressFill = document.getElementById('fs-progress-fill');
        const currentTimeEl = document.getElementById('fs-current-time');
        const totalDurationEl = document.getElementById('fs-total-duration');
        const fsLikeBtn = document.getElementById('fs-like-btn');
        const fsAddPlaylistBtn = document.getElementById('fs-add-playlist-btn');
        const fsQueueBtn = document.getElementById('fs-queue-btn');
        const artistEl = document.getElementById('fullscreen-track-artist');
        const albumEl = document.getElementById('fullscreen-track-album');

        if (artistEl) {
            artistEl.style.cursor = 'pointer';
            artistEl.onclick = () => {
                if (this.player.currentTrack && this.player.currentTrack.artist) {
                    this.closeFullscreenCover();
                    navigate(`/artist/${this.player.currentTrack.artist.id}`);
                }
            };
        }

        if (albumEl) {
            albumEl.style.cursor = 'pointer';
            albumEl.onclick = async () => {
                const current = this.player.currentTrack;
                if (current?.album) {
                    this.closeFullscreenCover();
                    const albumId =
                        (await this.api.catalogEntityId?.(current, 'album', current.album.id)) ?? current.album.id;
                    navigate(`/album/${albumId}`);
                }
            };
        }

        const updatePlayBtn = () => this.player.renderPlayState();

        updatePlayBtn();

        playBtn.onclick = () => {
            this.player.handlePlayPause();
            updatePlayBtn();
        };

        prevBtn.onclick = () => this.player.playPrev();
        nextBtn.onclick = () => this.player.playNext();

        shuffleBtn.onclick = () => {
            this.player.toggleShuffle();
            shuffleBtn.classList.toggle('active', this.player.shuffleActive);
            shuffleBtn.setAttribute('aria-pressed', String(this.player.shuffleActive));
        };

        const updateRepeat = (mode) => {
            repeatBtn.classList.toggle('active', mode !== REPEAT_MODE.OFF);
            repeatBtn.innerHTML = mode === REPEAT_MODE.ONE ? SVG_REPEAT_ONE(24) : SVG_REPEAT(24);
            const label =
                mode === REPEAT_MODE.ONE ? 'Repeat Track' : mode === REPEAT_MODE.ALL ? 'Repeat Queue' : 'Repeat';
            repeatBtn.dataset.tooltip = label;
            repeatBtn.setAttribute('aria-label', label);
        };
        repeatBtn.onclick = async () => updateRepeat(await this.player.toggleRepeat());

        if (visualizerBtn) {
            visualizerBtn.onclick = async () => {
                const isOn = visualizerSettings.isEnabled() && !this.fullscreenVisualizerSuppressed;
                this.fullscreenVisualizerSuppressed = isOn;
                if (!isOn && !visualizerSettings.isEnabled()) {
                    // The settings switch owns the stored value, so the button flips that switch
                    const settingToggle = document.getElementById('visualizer-enabled-toggle');
                    settingToggle.checked = true;
                    settingToggle.dispatchEvent(new Event('change'));
                }
                await this.refreshFullscreenVisualizerState(this.player.activeElement);
            };
        }

        // This runs on every opening, so the listeners of the previous opening are removed first
        this._fullscreenListeners?.abort();
        this._fullscreenListeners = new AbortController();
        const { signal } = this._fullscreenListeners;

        const getBarPosition = (bar, e) => {
            const rect = bar.getBoundingClientRect();
            return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        };

        /** Reports the pointer position while a bar is dragged. Capture keeps the drag going outside the bar. */
        const bindBarDrag = (bar, { onStart, onMove, onEnd }) => {
            bar.addEventListener(
                'pointerdown',
                (e) => {
                    if (e.button !== 0) return;
                    bar.setPointerCapture(e.pointerId);
                    onStart?.();
                    onMove(getBarPosition(bar, e));
                },
                { signal }
            );
            bar.addEventListener(
                'pointermove',
                (e) => {
                    if (bar.hasPointerCapture(e.pointerId)) onMove(getBarPosition(bar, e));
                },
                { signal }
            );
            bar.addEventListener('lostpointercapture', () => onEnd?.(), { signal });
        };

        let isFsSeeking = false;
        let wasFsPlaying = false;
        let seekPosition = 0;

        bindBarDrag(progressBar, {
            onStart: () => {
                const activeEl = this.player.activeElement;
                isFsSeeking = true;
                wasFsPlaying = !activeEl.paused;
                if (wasFsPlaying) activeEl.pause();
            },
            onMove: (position) => {
                seekPosition = position;
                const { duration } = this.player.activeElement;
                if (isNaN(duration)) return;
                progressFill.style.width = `${position * 100}%`;
                currentTimeEl.textContent = formatTime(position * duration);
            },
            onEnd: () => {
                isFsSeeking = false;
                const { duration } = this.player.activeElement;
                if (!isNaN(duration)) void this.player.seekTo(seekPosition * duration, { resume: wasFsPlaying });
            },
        });
        bindSliderKeys(
            progressBar,
            5,
            (value) => {
                const { duration } = this.player.activeElement;
                if (!Number.isFinite(duration) || duration <= 0) return;
                const time = Math.min(value, duration);
                updateSliderValue(progressBar, time, duration, formatTime(time));
                void this.player.seekTo(time);
            },
            signal
        );

        progressBar.addEventListener(
            'mousemove',
            (e) => {
                if (isFsSeeking) return; // The time label already follows the drag
                const duration = this.player.activeElement.duration;
                if (!Number.isFinite(duration) || duration <= 0) return;
                const position = getBarPosition(progressBar, e);
                seekTooltip.textContent = formatTime(position * duration);
                seekTooltip.style.left = `${position * 100}%`;
                seekTooltip.style.opacity = '1';
            },
            { signal }
        );
        progressBar.addEventListener('mouseleave', () => (seekTooltip.style.opacity = '0'), { signal });

        if (fsLikeBtn) {
            fsLikeBtn.onclick = () => document.getElementById('now-playing-like-btn')?.click();
        }
        if (fsAddPlaylistBtn) {
            fsAddPlaylistBtn.onclick = () => document.getElementById('now-playing-add-playlist-btn')?.click();
        }
        if (fsQueueBtn) {
            fsQueueBtn.onclick = () => {
                document.getElementById('queue-btn')?.click();
            };
        }

        shuffleBtn.classList.toggle('active', this.player.shuffleActive);
        shuffleBtn.setAttribute('aria-pressed', String(this.player.shuffleActive));
        updateRepeat(this.player.repeatMode);

        // Fullscreen volume controls
        const fsVolumeBtn = document.getElementById('fs-volume-btn');
        const fsVolumeBar = document.getElementById('fs-volume-bar');
        const fsVolumeFill = document.getElementById('fs-volume-fill');

        if (fsVolumeBtn && fsVolumeBar && fsVolumeFill) {
            const updateFsVolumeUI = () => {
                const activeEl = this.player.activeElement;
                const { muted } = activeEl;
                const volume = this.player.userVolume;
                fsVolumeBtn.innerHTML = muted || volume === 0 ? SVG_MUTE(20) : SVG_VOLUME(20);
                fsVolumeBtn.classList.toggle('muted', muted || volume === 0);
                const effectiveVolume = muted ? 0 : volume * 100;
                const muteLabel = muted ? 'Unmute' : 'Mute';
                fsVolumeBtn.setAttribute('aria-label', muteLabel);
                fsVolumeBtn.dataset.tooltip = muteLabel;
                updateSliderValue(fsVolumeBar, effectiveVolume, 100, `${Math.round(effectiveVolume)}%`);
                fsVolumeFill.style.setProperty('--fs-volume-level', `${effectiveVolume}%`);
                fsVolumeFill.style.width = `${effectiveVolume}%`;
            };

            fsVolumeBtn.onclick = () => {
                const activeEl = this.player.activeElement;
                activeEl.muted = !activeEl.muted;
                localStorage.setItem('muted', activeEl.muted);
                updateFsVolumeUI();
            };

            const handleFsVolumeWheel = (e) => {
                e.preventDefault();

                const delta = e.deltaY > 0 ? -0.05 : 0.05;
                const currentVolume = this.player.userVolume;
                const newVolume = Math.max(0, Math.min(1, currentVolume + delta));

                const activeEl = this.player.activeElement;
                if (delta > 0 && activeEl.muted) {
                    activeEl.muted = false;
                    localStorage.setItem('muted', false);
                }

                this.player.setVolume(newVolume);
                updateFsVolumeUI();
            };

            [fsVolumeBar, fsVolumeBtn].forEach((el) => {
                el.addEventListener('wheel', handleFsVolumeWheel, { passive: false, signal });
            });

            const setVolume = (volume) => {
                this.player.setVolume(volume);
                const activeEl = this.player.activeElement;
                if (activeEl.muted && volume > 0) {
                    activeEl.muted = false;
                    localStorage.setItem('muted', false);
                }
                updateFsVolumeUI();
            };
            bindBarDrag(fsVolumeBar, { onMove: setVolume });
            bindSliderKeys(fsVolumeBar, 5, (value) => setVolume(value / 100), signal);

            this.player.activeElement.addEventListener('volumechange', updateFsVolumeUI, { signal });
            window.addEventListener('volume-change', updateFsVolumeUI, { signal });
            updateFsVolumeUI();
        }

        const update = () => {
            if (document.getElementById('fullscreen-cover-overlay').style.display === 'none') return;

            const activeEl = this.player.activeElement;
            const duration = activeEl.duration || 0;
            const current = activeEl.currentTime || 0;

            if (Number.isFinite(duration) && duration > 0 && !this.player.isLoadingTrack) {
                // Only update progress if not currently seeking (user is dragging)
                if (!isFsSeeking) {
                    const percent = (current / duration) * 100;
                    progressFill.style.width = `${percent}%`;
                    currentTimeEl.textContent = formatTime(current);
                    updateSliderValue(progressBar, current, duration, formatTime(current));
                }
                totalDurationEl.textContent = formatTime(duration);
            }

            updatePlayBtn();
            this.fullscreenUpdateInterval = requestAnimationFrame(update);
        };

        if (this.fullscreenUpdateInterval) cancelAnimationFrame(this.fullscreenUpdateInterval);
        this.fullscreenUpdateInterval = requestAnimationFrame(update);
    },
};
