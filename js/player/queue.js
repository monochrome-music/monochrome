import { localLibrary } from '../localLibrary.js';
import { queueManager } from '../storage.js';
import { formatTime } from '../duration.js';
import { REPEAT_MODE } from '../repeatMode.js';
import { getTrackArtistsHTML } from '../trackMarkup.js';
import { getTrackTitle, getTrackYearDisplay } from '../trackMetadata.js';
import { getPlayerPresenter } from '../playerPresenter.js';

const PLAYBACK_POSITION_KEY = 'monochrome-playback-position';

/** Queue contents, order, and what is remembered between visits. */
export const playerQueue = {
    loadQueueState() {
        const savedState = queueManager.getQueue();
        if (savedState) {
            const restore = (tracks) => (tracks || []).map((track) => localLibrary.refresh(track));
            this.queue = restore(savedState.queue);
            this.shuffledQueue = restore(savedState.shuffledQueue);
            this.originalQueueBeforeShuffle = restore(savedState.originalQueueBeforeShuffle);
            this.currentQueueIndex = savedState.currentQueueIndex ?? -1;
            this.shuffleActive = savedState.shuffleActive || false;
            this.repeatMode = savedState.repeatMode !== undefined ? savedState.repeatMode : REPEAT_MODE.OFF;

            // Restore current track if queue exists and index is valid
            const currentQueue = this.shuffleActive ? this.shuffledQueue : this.queue;
            if (this.currentQueueIndex >= 0 && this.currentQueueIndex < currentQueue.length) {
                this.currentTrack = currentQueue[this.currentQueueIndex];

                // Restore UI
                const track = this.currentTrack;
                const trackTitle = getTrackTitle(track);
                const trackArtistsHTML = getTrackArtistsHTML(track);
                const yearDisplay = getTrackYearDisplay(track);

                const coverEl = document.querySelector('.now-playing-bar .cover');
                const titleEl = document.querySelector('.now-playing-bar .title');
                const albumEl = document.querySelector('.now-playing-bar .album');
                const artistEl = document.querySelector('.now-playing-bar .artist');

                if (coverEl) {
                    const coverId = track.image || track.cover || track.album?.cover;
                    const coverUrl = this.api.getCoverUrl(coverId);
                    const setImage = (img) => {
                        if (img.getAttribute('src') === coverUrl) return;
                        img.crossOrigin = 'anonymous';
                        img.src = coverUrl;
                    };
                    if (coverEl.tagName === 'VIDEO') {
                        const img = document.createElement('img');
                        img.crossOrigin = 'anonymous';
                        img.referrerPolicy = 'no-referrer';
                        img.className = coverEl.className;
                        img.id = coverEl.id;
                        setImage(img);
                        coverEl.replaceWith(img);
                    } else {
                        setImage(coverEl);
                    }
                }
                this.ensureNowPlayingCover(track);
                if (titleEl) {
                    this.updateNowPlayingTitle(track);
                }
                if (albumEl) {
                    const albumTitle = track.album?.title || '';
                    if (albumTitle && albumTitle !== trackTitle) {
                        albumEl.textContent = albumTitle;
                        albumEl.style.display = 'block';
                    } else {
                        albumEl.textContent = '';
                        albumEl.style.display = 'none';
                    }
                }
                if (artistEl) artistEl.innerHTML = trackArtistsHTML + yearDisplay;

                // Fetch album release date in background if missing
                if (!yearDisplay && track.album?.id) {
                    this.loadAlbumYear(track, trackArtistsHTML, artistEl);
                }

                const totalDurationEl = document.getElementById('total-duration');
                if (totalDurationEl) totalDurationEl.textContent = formatTime(track.duration);

                this.updatePlayingTrackIndicator();
                this.updateMediaSession(track);
            }
        }
    },

    savePlaybackPosition() {
        const el = this.activeElement;
        const track = this.currentTrack;
        if (!track || !el) return;
        if (!(el.src || el.currentSrc)) return;
        const time = el.currentTime;
        const duration = el.duration || track.duration || 0;
        try {
            if (!time || (duration && duration - time < 5)) {
                localStorage.removeItem(PLAYBACK_POSITION_KEY);
            } else {
                localStorage.setItem(
                    PLAYBACK_POSITION_KEY,
                    JSON.stringify({ id: String(track.id), time: Math.floor(time * 10) / 10 })
                );
            }
        } catch {}
    },

    restorePlaybackPosition() {
        this.resumePosition = 0;
        const track = this.currentTrack;
        if (!track) return;
        let saved = null;
        try {
            saved = JSON.parse(localStorage.getItem(PLAYBACK_POSITION_KEY) || 'null');
        } catch {}
        if (!saved || saved.id !== String(track.id) || !(saved.time > 0)) return;
        this.resumePosition = saved.time;
        const duration = track.duration || 0;
        const pct = duration ? Math.min(100, (saved.time / duration) * 100) : 0;
        document.querySelectorAll('#progress-fill, #fs-progress-fill').forEach((el) => (el.style.width = `${pct}%`));
        document
            .querySelectorAll('#current-time, #fs-current-time')
            .forEach((el) => (el.textContent = formatTime(saved.time)));
    },

    trackPlaybackPosition() {
        let last = 0;
        const onTime = (e) => {
            if (e.target !== this.activeElement) return;
            const now = Date.now();
            if (now - last < 3000) return;
            last = now;
            this.savePlaybackPosition();
        };
        const onPause = (e) => {
            if (e.target === this.activeElement) this.savePlaybackPosition();
        };
        [...this.audioElements, this.video].filter(Boolean).forEach((element) => {
            element.addEventListener('timeupdate', onTime);
            element.addEventListener('pause', onPause);
            element.addEventListener('seeked', onPause);
        });
        window.addEventListener('pagehide', () => this.savePlaybackPosition());
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') this.savePlaybackPosition();
        });
    },

    ensureNowPlayingCover(track, imgEl = document.querySelector('.now-playing-bar .cover')) {
        if (!track || !imgEl || imgEl.tagName !== 'IMG' || track.isLocal || track.type === 'video') return;
        const fallback = '/images/cover_placeholder.svg';
        const lookup = async () => {
            const key = `${track.id}:${track.album?.id ?? ''}`;
            this._coverLookups ??= new Map();
            if (this._coverLookups.has(key)) return this._coverLookups.get(key);
            const pending = (async () => {
                let cover = null;
                if (track.album?.id) {
                    cover = (await this.api.getAlbum(track.album.id).catch(() => null))?.album?.cover || null;
                }
                if (
                    !cover &&
                    track.id &&
                    !track.isPodcast &&
                    !track.isTracker &&
                    !/^(podcast_|tracker-)/.test(String(track.id))
                ) {
                    const meta = await this.api.getTrackMetadata(track.id).catch(() => null);
                    cover = meta?.album?.cover || meta?.image || meta?.cover || null;
                }
                return cover;
            })();
            this._coverLookups.set(key, pending);
            return pending;
        };
        const apply = async () => {
            const cover = await lookup();
            const url = cover && this.api.getCoverUrl(cover);
            if (!url || url === fallback || this._failedCovers?.has(url) || this.currentTrack?.id !== track.id) return;
            track.album = { ...(track.album || {}), cover };
            const current = document.querySelector('.now-playing-bar .cover');
            if (current?.tagName === 'IMG') {
                current.src = url;
            }
            this.updateMediaSession(track);
            void this.saveQueueState().catch(() => {});
        };
        const src = imgEl.getAttribute('src') || '';
        if (!src || src.endsWith(fallback)) {
            void apply();
            return;
        }
        const failed = (this._failedCovers ??= new Set());
        const giveUp = () => {
            if (imgEl.getAttribute('src') !== src) return;
            imgEl.src = fallback;
            failed.add(src);
            void apply();
        };
        imgEl.addEventListener(
            'error',
            () => {
                if (imgEl.getAttribute('src') !== src) return;
                if (!imgEl.hasAttribute('crossorigin')) return giveUp();
                imgEl.removeAttribute('crossorigin');
                imgEl.addEventListener('error', giveUp, { once: true });
                imgEl.src = src;
            },
            { once: true }
        );
    },

    async saveQueueState() {
        queueManager.saveQueue({
            queue: this.queue,
            shuffledQueue: this.shuffledQueue,
            originalQueueBeforeShuffle: this.originalQueueBeforeShuffle,
            currentQueueIndex: this.currentQueueIndex,
            shuffleActive: this.shuffleActive,
            repeatMode: this.repeatMode,
        });

        if (window.renderQueueFunction) {
            await window.renderQueueFunction();
        }
    },

    async toggleShuffle() {
        this.shuffleActive = !this.shuffleActive;

        if (this.shuffleActive) {
            this.originalQueueBeforeShuffle = [...this.queue];
            this.originalQueueBeforeShuffle.forEach((t, i) => (t._originalIndex = i));
            const currentTrack = this.queue[this.currentQueueIndex];

            const tracksToShuffle = [...this.queue];
            if (currentTrack && this.currentQueueIndex >= 0) {
                tracksToShuffle.splice(this.currentQueueIndex, 1);
            }

            for (let i = tracksToShuffle.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [tracksToShuffle[i], tracksToShuffle[j]] = [tracksToShuffle[j], tracksToShuffle[i]];
            }

            if (currentTrack) {
                this.shuffledQueue = [currentTrack, ...tracksToShuffle];
                this.currentQueueIndex = 0;
            } else {
                this.shuffledQueue = tracksToShuffle;
                this.currentQueueIndex = -1;
            }
        } else {
            const currentTrack = this.shuffledQueue[this.currentQueueIndex];
            this.queue = [...this.originalQueueBeforeShuffle];
            this.currentQueueIndex =
                currentTrack?._originalIndex ?? this.queue.findIndex((t) => t.id === currentTrack?.id);
            if (this.currentQueueIndex === -1) {
                this.currentQueueIndex = this.queue.findIndex((t) => t.id === currentTrack?.id);
            }
        }

        this.preloadCache.clear();
        this.preloadNextTracks();
        await this.saveQueueState();
    },

    async toggleRepeat() {
        this.repeatMode = (this.repeatMode + 1) % 3;
        await this.saveQueueState();
        return this.repeatMode;
    },

    async setQueue(tracks, startIndex = 0, isRadio = false) {
        if (!isRadio) {
            this.disableRadio();
        }
        this.queue = tracks;
        this.currentQueueIndex = startIndex;
        this.shuffleActive = false;
        this.preloadCache.clear();
        await this.saveQueueState();
    },

    async addToQueue(trackOrTracks) {
        const tracks = Array.isArray(trackOrTracks) ? trackOrTracks : [trackOrTracks];
        this.queue.push(...tracks);

        if (this.shuffleActive) {
            this.shuffledQueue.push(...tracks);
            this.originalQueueBeforeShuffle.push(...tracks);
            this.originalQueueBeforeShuffle.forEach((track, index) => {
                track._originalIndex = index;
            });
        }

        if (!this.currentTrack || this.currentQueueIndex === -1) {
            this.currentQueueIndex = this.getCurrentQueue().length - tracks.length;
            await this.playTrackFromQueue(0, 0);
        }
        await this.saveQueueState();
    },

    async addNextToQueue(trackOrTracks) {
        const tracks = Array.isArray(trackOrTracks) ? trackOrTracks : [trackOrTracks];
        const currentQueue = this.shuffleActive ? this.shuffledQueue : this.queue;
        const insertIndex = this.currentQueueIndex + 1;

        // Insert after current track
        currentQueue.splice(insertIndex, 0, ...tracks);

        // If we are shuffling, we might want to also add it to the original queue for consistency,
        // though syncing that is tricky. The standard logic often just appends to the active queue view.
        if (this.shuffleActive) {
            const currentTrack = this.shuffledQueue[this.currentQueueIndex];
            const originalIndex =
                currentTrack?._originalIndex ??
                this.originalQueueBeforeShuffle.findIndex((t) => t.id === currentTrack?.id);

            if (originalIndex !== -1 && originalIndex !== undefined) {
                this.originalQueueBeforeShuffle.splice(originalIndex + 1, 0, ...tracks);
            } else {
                this.originalQueueBeforeShuffle.push(...tracks); // Sync original queue
            }
            this.originalQueueBeforeShuffle.forEach((t, i) => (t._originalIndex = i));
        }

        await this.saveQueueState();
        this.preloadNextTracks(); // Update preload since next track changed
    },

    async removeFromQueue(index) {
        const currentQueue = this.shuffleActive ? this.shuffledQueue : this.queue;

        const isRemovingCurrent = index === this.currentQueueIndex;

        if (index < this.currentQueueIndex) {
            this.currentQueueIndex--;
        }

        const removedTrack = currentQueue.splice(index, 1)[0];

        if (this.shuffleActive) {
            // Also remove from original queue
            const originalIndex =
                removedTrack._originalIndex ??
                this.originalQueueBeforeShuffle.findIndex((t) => t.id === removedTrack.id); // Simple ID check
            if (originalIndex !== -1 && originalIndex !== undefined) {
                this.originalQueueBeforeShuffle.splice(originalIndex, 1);
            }
            this.originalQueueBeforeShuffle.forEach((t, i) => (t._originalIndex = i));
        }

        if (isRemovingCurrent) {
            if (this.currentQueueIndex < currentQueue.length) {
                await this.playTrackFromQueue(0, 0);
            } else {
                this.playbackSequence++;
                this.setLoadingState(false);
                const el = this.activeElement;
                if (el) {
                    el.pause();
                    el.src = '';
                }
                this.currentTrack = null;
                this.currentQueueIndex = -1;
                getPlayerPresenter()?.setCurrentTrack(null);
            }
        }

        await this.saveQueueState();
        this.preloadNextTracks();
    },

    async clearQueue() {
        if (this.currentTrack) {
            this.queue = [this.currentTrack];

            if (this.shuffleActive) {
                this.shuffledQueue = [this.currentTrack];
                this.originalQueueBeforeShuffle = [this.currentTrack];
            } else {
                this.shuffledQueue = [];
                this.originalQueueBeforeShuffle = [];
            }
            this.currentQueueIndex = 0;
        } else {
            this.queue = [];
            this.shuffledQueue = [];
            this.originalQueueBeforeShuffle = [];
            this.currentQueueIndex = -1;
        }

        this.preloadCache.clear();
        await this.saveQueueState();
    },

    async wipeQueue() {
        const el = this.activeElement;
        el.pause();
        el.src = '';
        this.currentTrack = null;
        this.queue = [];
        this.shuffledQueue = [];
        this.originalQueueBeforeShuffle = [];
        this.currentQueueIndex = -1;
        await this.saveQueueState();
        getPlayerPresenter()?.setCurrentTrack(null);
        if (window.renderQueueFunction) {
            await window.renderQueueFunction();
        }
    },

    async moveInQueue(fromIndex, toIndex) {
        const currentQueue = this.shuffleActive ? this.shuffledQueue : this.queue;

        if (fromIndex < 0 || fromIndex >= currentQueue.length) return;
        if (toIndex < 0 || toIndex >= currentQueue.length) return;

        const [track] = currentQueue.splice(fromIndex, 1);
        currentQueue.splice(toIndex, 0, track);

        if (this.currentQueueIndex === fromIndex) {
            this.currentQueueIndex = toIndex;
        } else if (fromIndex < this.currentQueueIndex && toIndex >= this.currentQueueIndex) {
            this.currentQueueIndex--;
        } else if (fromIndex > this.currentQueueIndex && toIndex <= this.currentQueueIndex) {
            this.currentQueueIndex++;
        }
        await this.saveQueueState();
    },

    getCurrentQueue() {
        return this.shuffleActive ? this.shuffledQueue : this.queue;
    },

    getNextTrack() {
        const currentQueue = this.getCurrentQueue();
        if (this.currentQueueIndex === -1 || currentQueue.length === 0) return null;

        const nextIndex = this.currentQueueIndex + 1;
        if (nextIndex < currentQueue.length) {
            return currentQueue[nextIndex];
        } else if (this.repeatMode === REPEAT_MODE.ALL) {
            return currentQueue[0];
        }
        return null;
    },
};
