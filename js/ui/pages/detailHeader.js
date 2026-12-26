import { setPageMeta } from '../../pageMeta.js';
import { db } from '../../db.js';
import { findKnownItem, findMovedItem } from '../../movedItems.js';
import { createPlaceholder } from '../../trackMarkup.js';
import { trackDataStore } from '../../trackMetadata.js';

export const toPlainText = (html) =>
    new DOMParser()
        .parseFromString(html || '', 'text/html')
        .body.textContent.replace(/\s+/g, ' ')
        .trim();

/** Header, loading, and error states shared by every detail page. */
export const detailHeader = {
    // Hides the actions that need the online catalog, such as saving and downloading, for files on this device
    markLocalPage(titleEl, item) {
        titleEl.closest('.page').classList.toggle('is-local', Boolean(item.isLocal));
    },

    // Clears a detail header and shows placeholders while its data loads
    showDetailSkeleton(imageEl, titleEl, lineEls) {
        const page = titleEl.closest('.page');
        page.classList.remove('has-failed', 'is-local');
        this.hideListControls(page);
        imageEl.removeAttribute('src');
        titleEl.innerHTML = '<span class="skeleton skeleton-title"></span>';
        lineEls.forEach((line, index) => {
            line.innerHTML = index === 0 ? '<span class="skeleton skeleton-line"></span>' : '';
        });
    },

    // Saved and curated links outlive catalog IDs, so a missing album or artist is looked up again by name
    async openMovedItem(type, id) {
        try {
            const [savedAlbums, savedArtists, picks] = await Promise.all([
                db.getFavorites('album'),
                db.getFavorites('artist'),
                fetch('/editors-picks.json').then((response) => (response.ok ? response.json() : [])),
            ]);
            const known = findKnownItem(type, id, { savedAlbums, savedArtists, picks });
            const moved = known && (await findMovedItem(type, known, this.api));
            if (!moved || String(moved.id) === String(id)) return false;
            const path = `/${type}/${moved.id}`;
            if (window.location.pathname !== `/${type}/${id}`) return true;
            window.history.replaceState(window.history.state, '', path);
            await (type === 'album' ? this.renderAlbumPage(moved.id) : this.renderArtistPage(moved.id));
            return true;
        } catch (error) {
            console.warn(`Failed to find the moved ${type} ${id}:`, error);
            return false;
        }
    },

    showDetailError(label, error, titleEl, lineEls, container) {
        console.error(`Failed to load the ${label.toLowerCase()}:`, error);
        titleEl.closest('.page').classList.add('has-failed');
        titleEl.textContent = `${label} Not Available`;
        lineEls.forEach((line) => {
            line.textContent = '';
        });
        container.innerHTML = createPlaceholder(
            error.userMessage || `This ${label} Did Not Load. Check Your Connection and Try Again.`
        );
    },

    // Shows a still cover or, when the release has one, its looping video cover
    async setDetailCover(element, coverUrl, videoCoverUrl = null) {
        const tagName = videoCoverUrl ? 'VIDEO' : 'IMG';
        let media = element;
        if (element.tagName !== tagName) {
            media = document.createElement(tagName);
            media.id = element.id;
            media.className = element.className;
        }
        if (videoCoverUrl) {
            Object.assign(media, { autoplay: true, loop: true, muted: true, playsInline: true, preload: 'auto' });
            await this.setupHlsVideo(media, videoCoverUrl, media === element ? null : element);
        } else {
            Object.assign(media, { alt: element.alt || '', crossOrigin: 'anonymous', referrerPolicy: 'no-referrer' });
            media.src = coverUrl;
        }
        if (media !== element) element.replaceWith(media);
    },

    // Links a header heart button to its item and shows whether the item is saved
    async setHeaderLike(buttonId, type, item) {
        const button = document.getElementById(buttonId);
        button.style.display = '';
        trackDataStore.set(button, item);
        await this.updateLikeState(button.parentElement, type, type === 'playlist' ? item.uuid : item.id);
    },

    setHeaderMenu(buttonId, type, item) {
        const button = document.getElementById(buttonId);
        button.dataset.type = type;
        button.dataset.id = type === 'playlist' ? item.uuid : item.id;
        trackDataStore.set(button, item);
    },

    async renderUnavailablePage() {
        await this.showPage('unavailable');
        setPageMeta({ title: 'Not Available', index: false });
    },

    async renderNotFoundPage() {
        await this.showPage('not-found');
        setPageMeta({ title: 'Page Not Found', index: false });
    },

    async setupHlsVideo(video, result, fallbackImg) {
        if (!result) return;
        const url = typeof result === 'string' ? result : result.videoUrl || result.hlsUrl;
        if (!url) return;

        video._hls?.destroy();
        video._hls = null;

        let isHls = false;
        try {
            isHls = new URL(url, globalThis.location?.href || 'http://localhost').pathname.endsWith('.m3u8');
        } catch {
            isHls = url.includes('.m3u8');
        }

        if (isHls) {
            const Hls = (await import('hls.js')).default;
            if (Hls.isSupported()) {
                const hls = new Hls();
                video._hls = hls;
                hls.loadSource(url);
                hls.attachMedia(video);
                hls.on(Hls.Events.MANIFEST_PARSED, () => {
                    if (!video.autoplay) return;
                    video.play().catch((e) => {
                        console.warn('Autoplay failed, muted play might be required:', e);
                        video.muted = true;
                        video.play().catch(() => {});
                    });
                });
                hls.on(Hls.Events.ERROR, (_event, data) => {
                    if (data.fatal) {
                        console.warn('HLS fatal error:', data.type);
                        if (fallbackImg) video.replaceWith(fallbackImg);
                        hls.destroy();
                        if (video._hls === hls) video._hls = null;
                    }
                });
            } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
                // safari supports HLS natively
                try {
                    video.src = url;
                } catch {
                    if (fallbackImg) video.replaceWith(fallbackImg);
                }
            } else {
                if (fallbackImg) video.replaceWith(fallbackImg);
            }
        } else {
            // MP4
            try {
                video.src = url;
            } catch {
                if (fallbackImg) video.replaceWith(fallbackImg);
                return;
            }
            if (video.autoplay) {
                video.play().catch((e) => {
                    console.warn('MP4 autoplay failed:', e);
                    video.muted = true;
                    video.play().catch(() => {});
                });
            }
        }
        video.onerror = async () => {
            if (result.hlsUrl) {
                // HLS fallback (for some reason alot of animated covers js dont work on MP4 lol)
                await this.setupHlsVideo(video, { videoUrl: null, hlsUrl: result.hlsUrl }, fallbackImg);
            } else {
                if (fallbackImg) video.replaceWith(fallbackImg);
            }
        };
    },

    async replaceVideoArtwork(container, type, id, result) {
        const url = result.videoUrl || result.hlsUrl;
        if (!url) return;

        const card = container.querySelector(`[data-${type}-id="${id}"]`);
        if (!card) return;
        const img = card.querySelector('.card-image');
        if (img && img.tagName !== 'VIDEO') {
            const video = document.createElement('video');
            video.autoplay = true;
            video.loop = true;
            video.muted = true;
            video.playsInline = true;
            video.preload = 'auto';
            video.className = img.className;
            video.id = img.id;
            video.style.objectFit = 'cover';

            video.poster = img.src;

            video.onerror = async () => {
                if (video.src === result.videoUrl && result.hlsUrl) {
                    await this.setupHlsVideo(video, { videoUrl: null, hlsUrl: result.hlsUrl }, img);
                    return;
                }
                video.replaceWith(img);
            };

            video.addEventListener(
                'error',
                async (e) => {
                    if (video.src === result.videoUrl && result.hlsUrl) {
                        await this.setupHlsVideo(video, { videoUrl: null, hlsUrl: result.hlsUrl }, img);
                        return;
                    }
                    console.warn('Video decoding error:', e);
                    video.replaceWith(img);
                },
                true
            );

            img.replaceWith(video);

            await this.setupHlsVideo(video, result, img);
        }
    },
};
