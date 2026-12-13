//js/ui-interactions.js
import {
    getTrackTitle,
    getTrackArtists,
    escapeHtml,
    createQualityBadgeHTML,
    formatQualityBadgeText,
    createPlaceholder,
    formatCount,
} from './utils.js';
import { sidePanelManager } from './side-panel.js';
import { openContextMenu } from './events.js';
import { saveTracksToFavorites } from './favorites.js';
import { openPlaylistPicker } from './playlistDialogs.js';
import { downloadQualitySettings, contentBlockingSettings, settingsUiState } from './storage.js';
import { db } from './db.js';
import { syncManager } from './accounts/pocketbase.js';
import { showNotification } from './notifications.js';
import { downloadTracks } from './downloads.js';
import { SVG_CLOSE, SVG_DOWNLOAD, SVG_GRIP, SVG_HEART, SVG_HEART_FILLED, SVG_LIST_PLUS, SVG_TRASH } from './icons.js';
import { hapticSuccess } from './haptics.js';
import { getLocalFilesSupportInfo } from './platform-detection.js';

export function updateLocalFilesSupportUI() {
    const selectBtn = document.getElementById('select-local-folder-btn');
    const warning = document.getElementById('local-browser-warning');
    if (!selectBtn || !warning) return;

    const { supported, message } = getLocalFilesSupportInfo();

    if (supported) {
        selectBtn.style.display = '';
        warning.style.display = 'none';
        return;
    }

    selectBtn.style.display = 'none';
    if (message) warning.innerHTML = message;
    warning.style.display = 'block';
}

export function initializeUIInteractions(player, api, ui) {
    const queueBtn = document.getElementById('queue-btn');
    const libraryPage = document.getElementById('page-library');

    if (libraryPage) {
        libraryPage.addEventListener('dragstart', (e) => {
            const playlistCard = e.target.closest('.card.user-playlist');
            if (playlistCard) {
                e.dataTransfer.setData('text/playlist-id', playlistCard.dataset.userPlaylistId);
                e.dataTransfer.effectAllowed = 'move';
            }
        });

        const handleDragOver = (e) => {
            const folderCard = e.target.closest('.card[data-folder-id]');
            if (folderCard && e.dataTransfer.types.includes('text/playlist-id')) {
                e.preventDefault();
                folderCard.classList.add('drag-over');
            }
        };

        const handleDragLeave = (e) => {
            const folderCard = e.target.closest('.card[data-folder-id]');
            if (folderCard) {
                folderCard.classList.remove('drag-over');
            }
        };

        const handleDrop = async (e) => {
            e.preventDefault();
            const folderCard = e.target.closest('.card[data-folder-id]');
            if (folderCard) {
                folderCard.classList.remove('drag-over');
                const playlistId = e.dataTransfer.getData('text/playlist-id');
                const folderId = folderCard.dataset.folderId;

                if (playlistId && folderId) {
                    const updatedFolder = await db.addPlaylistToFolder(folderId, playlistId);
                    await syncManager.syncUserFolder(updatedFolder, 'update');
                    const subtitle = folderCard.querySelector('.card-subtitle');
                    if (subtitle) subtitle.textContent = formatCount(updatedFolder.playlists.length, 'Playlist');
                    showNotification(`Added to ${updatedFolder.name}`);
                }
            }
        };

        libraryPage.addEventListener('dragover', handleDragOver);
        libraryPage.addEventListener('dragleave', handleDragLeave);
        libraryPage.addEventListener('drop', handleDrop);
    }

    let queueStartIndex = 0;
    let queueEndIndex = 1000;
    let isQueueRendering = false;
    let topObserver = null;
    let bottomObserver = null;
    const QUEUE_VIRTUALIZATION_THRESHOLD = 1500;
    const QUEUE_MAX_RENDERED = 1000;
    const QUEUE_CHUNK_SIZE = 200;
    const ESTIMATED_ITEM_HEIGHT = 56;

    // Queue panel
    const renderQueueControls = async (container) => {
        const currentQueue = player.getCurrentQueue();
        const showActionBtns = currentQueue.length > 0;

        const queueButton = (id, label, icon) =>
            `<button type="button" id="${id}" class="btn-icon" aria-label="${label}" data-tooltip="${label}">${icon}</button>`;
        container.innerHTML = `
            ${
                showActionBtns
                    ? queueButton('download-queue-btn', 'Download Queue', SVG_DOWNLOAD(20)) +
                      queueButton('like-queue-btn', 'Save Queue to Library', SVG_HEART(20)) +
                      queueButton('add-queue-to-playlist-btn', 'Add Queue to Playlist', SVG_LIST_PLUS(20)) +
                      queueButton('clear-queue-btn', 'Clear Queue', SVG_TRASH(20))
                    : ''
            }
            ${queueButton('close-side-panel-btn', 'Close Queue', SVG_CLOSE(20))}
        `;

        container.querySelector('#close-side-panel-btn').addEventListener('click', () => {
            sidePanelManager.close();
        });

        const downloadBtn = container.querySelector('#download-queue-btn');
        if (downloadBtn) {
            downloadBtn.addEventListener('click', async () => {
                await downloadTracks(currentQueue, api, downloadQualitySettings.getQuality());
            });
        }

        const likeBtn = container.querySelector('#like-queue-btn');
        if (likeBtn) {
            likeBtn.addEventListener('click', async () => {
                const added = await saveTracksToFavorites(currentQueue);
                showNotification(
                    added > 0
                        ? `Saved ${formatCount(added, 'Track')} to Library`
                        : 'Every Track in the Queue Is Already Saved'
                );

                await refreshQueuePanel();
            });
        }

        const addToPlaylistBtn = container.querySelector('#add-queue-to-playlist-btn');
        if (addToPlaylistBtn) {
            addToPlaylistBtn.addEventListener('click', () => openPlaylistPicker(currentQueue));
        }

        const clearBtn = container.querySelector('#clear-queue-btn');
        if (clearBtn) {
            clearBtn.addEventListener('click', async () => {
                player.clearQueue();
                await refreshQueuePanel();
            });
        }
    };

    const renderQueueItemHTML = (track, index) => {
        if (contentBlockingSettings?.isHardcodedBlockedTrack(track)) return '';
        const isPlaying = index === player.currentQueueIndex;
        const isBlocked = contentBlockingSettings?.shouldHideTrack(track);
        const trackTitle = getTrackTitle(track);
        const trackArtists = getTrackArtists(track, { fallback: 'Unknown' });
        let qualityBadge = '';
        if (isPlaying && player.currentStreamInfo) {
            const badgeText = formatQualityBadgeText(player.currentStreamInfo, null, player.quality);
            if (badgeText) {
                qualityBadge = `<span class="quality-badge quality-hires" data-tooltip="${escapeHtml(badgeText)}">${escapeHtml(badgeText)}</span>`;
            }
        } else {
            qualityBadge = createQualityBadgeHTML(track);
        }
        const blockedTitle = isBlocked
            ? `data-tooltip="${contentBlockingSettings.isTrackBlocked(track.id) ? 'You Blocked This Track' : contentBlockingSettings.isArtistBlocked(track.artist?.id) ? 'You Blocked This Artist' : 'You Blocked This Album'}"`
            : '';

        const isVideo = track.type === 'video';
        const coverUrl =
            isVideo && track.imageId ? api.getVideoCoverUrl(track.imageId) : api.getCoverUrl(track.album?.cover);

        return `
        <div class="queue-track-item ${isPlaying ? 'playing' : ''} ${isBlocked ? 'blocked' : ''}" data-queue-index="${index}" data-track-id="${track.id}" ${blockedTitle}>
            <div class="drag-handle">
                ${SVG_GRIP(16)}
            </div>
            <div class="track-item-info">
                <img crossorigin="anonymous" referrerpolicy="no-referrer" src="${coverUrl}" alt=""
                     class="track-item-cover" loading="lazy">
                <div class="track-item-details">
                    <div class="title"><span class="track-title">${escapeHtml(trackTitle)}</span>${qualityBadge}</div>
                    <div class="artist">${escapeHtml(trackArtists)}</div>
                </div>
            </div>
            <button type="button" class="btn-icon queue-like-btn like-btn" data-action="toggle-like" aria-label="Save to Library" data-tooltip="Save to Library">
                ${SVG_HEART(20)}
            </button>
            <button type="button" class="btn-icon queue-remove-btn" data-track-index="${index}" aria-label="Remove From Queue" data-tooltip="Remove From Queue">
                ${SVG_CLOSE(20)}
            </button>
        </div>
    `;
    };

    const attachQueueDrag = (container) => {
        const DRAG_THRESHOLD = 5;
        const EDGE = 56;
        let drag = null;
        let suppressClick = false;

        const queueIndexOf = (el) => parseInt(el.dataset.queueIndex);

        const layout = () => {
            const { item, rows, from, slot } = drag;
            const scrollDelta = container.scrollTop - drag.startScroll;
            const dy = drag.lastY - drag.startY + scrollDelta;
            item.style.transform = `translateY(${dy}px)`;
            const center = drag.centers[from] + dy;
            let to = from;
            while (to < rows.length - 1 && center > drag.centers[to + 1]) to++;
            while (to > 0 && center < drag.centers[to - 1]) to--;
            drag.to = to;
            rows.forEach((row, k) => {
                if (k === from) return;
                const shift = from < k && k <= to ? -slot : to <= k && k < from ? slot : 0;
                row.style.transform = shift ? `translateY(${shift}px)` : '';
            });
        };

        const autoScroll = () => {
            if (!drag?.active) return;
            const box = container.getBoundingClientRect();
            let v = 0;
            if (drag.lastY < box.top + EDGE) v = -Math.ceil((box.top + EDGE - drag.lastY) / 4);
            else if (drag.lastY > box.bottom - EDGE) v = Math.ceil((drag.lastY - (box.bottom - EDGE)) / 4);
            if (v) {
                container.scrollTop += v;
                layout();
            }
            drag.raf = requestAnimationFrame(autoScroll);
        };

        const begin = () => {
            const { item } = drag;
            const list = item.parentElement;
            const rows = [...list.querySelectorAll(':scope > .queue-track-item')];
            const rects = rows.map((r) => r.getBoundingClientRect());
            const from = rows.indexOf(item);
            const next = rects[from + 1] || rects[from - 1];
            drag.slot = next ? Math.abs(next.top - rects[from].top) : rects[from].height;
            drag.rows = rows;
            drag.from = from;
            drag.to = from;
            drag.centers = rects.map((r) => r.top + r.height / 2);
            drag.active = true;
            list.classList.add('queue-reordering');
            item.classList.add('queue-dragging');
            document.body.classList.add('queue-drag-active');
            try {
                item.setPointerCapture(drag.pointerId);
            } catch {}
            drag.raf = requestAnimationFrame(autoScroll);
        };

        const finish = async (commit) => {
            const d = drag;
            drag = null;
            if (!d?.active) return;
            cancelAnimationFrame(d.raf);
            document.body.classList.remove('queue-drag-active');
            const list = d.item.parentElement;
            const fromQ = queueIndexOf(d.item);
            const toQ = d.rows[d.to] ? queueIndexOf(d.rows[d.to]) : fromQ;
            if (commit && d.item.isConnected && fromQ !== toQ) {
                const target = d.rows[d.to];
                list?.classList.remove('queue-reordering');
                d.rows.forEach((r) => (r.style.transform = ''));
                if (d.to > d.from) target.after(d.item);
                else target.before(d.item);
                d.item.classList.remove('queue-dragging');
                await player.moveInQueue(fromQ, toQ);
                await refreshQueuePanel();
                return;
            }
            d.item.classList.remove('queue-dragging');
            d.rows.forEach((r) => (r.style.transform = ''));
            setTimeout(() => list?.classList.remove('queue-reordering'), 200);
        };

        container.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 || drag) return;
            const item = e.target.closest('.queue-track-item');
            if (!item || item.classList.contains('blocked')) return;
            if (e.target.closest('button, a, input')) return;
            if (e.pointerType !== 'mouse' && !e.target.closest('.drag-handle')) return;
            drag = {
                item,
                pointerId: e.pointerId,
                startY: e.clientY,
                lastY: e.clientY,
                startScroll: container.scrollTop,
                active: false,
            };
            if (e.pointerType !== 'mouse') {
                e.preventDefault();
                begin();
            }
        });

        container.addEventListener('pointermove', (e) => {
            if (!drag || e.pointerId !== drag.pointerId) return;
            drag.lastY = e.clientY;
            if (!drag.active) {
                if (Math.abs(e.clientY - drag.startY) < DRAG_THRESHOLD) return;
                begin();
            }
            e.preventDefault();
            layout();
        });

        container.addEventListener('pointerup', (e) => {
            if (!drag || e.pointerId !== drag.pointerId) return;
            if (drag.active) suppressClick = true;
            void finish(true);
        });

        container.addEventListener('pointercancel', () => void finish(false));
        container.addEventListener('lostpointercapture', () => {
            if (drag?.active) void finish(true);
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && drag?.active) void finish(false);
        });

        container.addEventListener(
            'click',
            (e) => {
                if (!suppressClick) return;
                suppressClick = false;
                e.stopPropagation();
                e.preventDefault();
            },
            true
        );
        container.addEventListener('dragstart', (e) => {
            if (e.target.closest?.('.queue-track-item')) e.preventDefault();
        });
    };

    const attachQueueListeners = async (container) => {
        if (container._queueListenersAttached) return;

        container.addEventListener('click', async (e) => {
            const item = e.target.closest('.queue-track-item');
            if (!item) return;

            const index = parseInt(item.dataset.queueIndex);
            const removeBtn = e.target.closest('.queue-remove-btn');
            if (removeBtn) {
                e.stopPropagation();
                player.removeFromQueue(index);
                await refreshQueuePanel();
                return;
            }

            const likeBtn = e.target.closest('.queue-like-btn');
            if (likeBtn && likeBtn.dataset.action === 'toggle-like') {
                e.stopPropagation();
                const track = player.getCurrentQueue()[index];
                if (track) {
                    const added = await db.toggleFavorite('track', track);
                    await syncManager.syncLibraryItem('track', track, added);

                    likeBtn.classList.toggle('active', added);
                    likeBtn.innerHTML = added ? SVG_HEART_FILLED(20) : SVG_HEART(20);

                    await hapticSuccess();
                    showNotification(added ? `Saved ${track.title} to Library` : `Removed ${track.title} From Library`);
                }
                return;
            }

            if (item.classList.contains('blocked')) return;

            player.playAtIndex(index);
            await refreshQueuePanel();
        });

        container.addEventListener('contextmenu', async (e) => {
            const item = e.target.closest('.queue-track-item');
            if (!item) return;

            e.preventDefault();
            const index = parseInt(item.dataset.queueIndex);
            const track = player.getCurrentQueue()[index];
            if (track && !track.isLocal) {
                await openContextMenu(document.getElementById('context-menu'), track, track.type || 'track', {
                    x: e.clientX,
                    y: e.clientY,
                });
            }
        });

        attachQueueDrag(container);

        container._queueListenersAttached = true;
    };

    const renderQueueContent = async (container, isUpdate = false) => {
        const currentQueue = player.getCurrentQueue();

        if (currentQueue.length === 0) {
            container.innerHTML = createPlaceholder('The Queue Is Empty. Play Something to Fill It.');
            queueStartIndex = 0;
            queueEndIndex = QUEUE_MAX_RENDERED;
            return;
        }

        isQueueRendering = true;
        await attachQueueListeners(container);

        if (currentQueue.length > QUEUE_VIRTUALIZATION_THRESHOLD) {
            if (!isUpdate) {
                const currentIndex = player.currentQueueIndex || 0;
                queueStartIndex = Math.max(0, Math.floor((currentIndex - QUEUE_MAX_RENDERED / 2) / 100) * 100);
                queueEndIndex = Math.min(currentQueue.length, queueStartIndex + QUEUE_MAX_RENDERED);
            }

            const visibleTracks = currentQueue.slice(queueStartIndex, queueEndIndex);
            const topSpacerHeight = queueStartIndex * ESTIMATED_ITEM_HEIGHT;
            const bottomSpacerHeight = (currentQueue.length - queueEndIndex) * ESTIMATED_ITEM_HEIGHT;

            container.innerHTML = `
                <div class="queue-virtual-container">
                    <div id="queue-top-sentinel" style="height: 20px; margin-top: ${topSpacerHeight}px"></div>
                    <div class="queue-items-wrapper">
                        ${visibleTracks.map((track, i) => renderQueueItemHTML(track, queueStartIndex + i)).join('')}
                    </div>
                    <div id="queue-bottom-sentinel" style="height: 20px; margin-bottom: ${bottomSpacerHeight}px"></div>
                </div>
            `;

            if (topObserver) topObserver.disconnect();
            if (bottomObserver) bottomObserver.disconnect();

            bottomObserver = new IntersectionObserver(
                async (entries) => {
                    if (entries[0].isIntersecting && !isQueueRendering && queueEndIndex < currentQueue.length) {
                        queueEndIndex = Math.min(currentQueue.length, queueEndIndex + QUEUE_CHUNK_SIZE);
                        if (queueEndIndex - queueStartIndex > QUEUE_MAX_RENDERED) {
                            queueStartIndex += QUEUE_CHUNK_SIZE;
                        }
                        await renderQueueContent(container, true);
                    }
                },
                { root: container, rootMargin: '200px' }
            );

            topObserver = new IntersectionObserver(
                async (entries) => {
                    if (entries[0].isIntersecting && !isQueueRendering && queueStartIndex > 0) {
                        queueStartIndex = Math.max(0, queueStartIndex - QUEUE_CHUNK_SIZE);
                        if (queueEndIndex - queueStartIndex > QUEUE_MAX_RENDERED) {
                            queueEndIndex -= QUEUE_CHUNK_SIZE;
                        }
                        await renderQueueContent(container, true);
                    }
                },
                { root: container, rootMargin: '200px' }
            );

            topObserver.observe(container.querySelector('#queue-top-sentinel'));
            bottomObserver.observe(container.querySelector('#queue-bottom-sentinel'));
        } else {
            container.innerHTML = currentQueue.map((track, index) => renderQueueItemHTML(track, index)).join('');
            if (topObserver) topObserver.disconnect();
            if (bottomObserver) bottomObserver.disconnect();
        }

        container.querySelectorAll('.queue-track-item').forEach(async (item) => {
            const index = parseInt(item.dataset.queueIndex);
            const track = currentQueue[index];
            const likeBtn = item.querySelector('.queue-like-btn');
            if (likeBtn && track) {
                const isLiked = await db.isFavorite('track', track.id);
                likeBtn.classList.toggle('active', isLiked);
                likeBtn.innerHTML = isLiked ? SVG_HEART_FILLED(20) : SVG_HEART(20);
            }
        });

        isQueueRendering = false;
    };

    const refreshQueuePanel = async () => {
        await sidePanelManager.refresh('queue', renderQueueControls, renderQueueContent, { noClear: true });
    };

    const openQueuePanel = () => {
        sidePanelManager.open('queue', 'Queue', renderQueueControls, renderQueueContent);

        setTimeout(() => {
            const container = document.getElementById('side-panel-content');
            const playingItem = container?.querySelector('.queue-track-item.playing');
            if (playingItem) {
                playingItem.scrollIntoView({ block: 'center', behavior: 'auto' });
            }
        }, 100);
    };

    queueBtn.addEventListener('click', openQueuePanel);

    // Expose renderQueue for external updates (e.g. shuffle, add to queue)
    window.renderQueueFunction = async () => {
        if (sidePanelManager.isActive('queue')) {
            await refreshQueuePanel();
        }

        const overlay = document.getElementById('fullscreen-cover-overlay');
        if (overlay && getComputedStyle(overlay).display !== 'none') {
            ui.updateFullscreenMetadata(player.currentTrack, player.getNextTrack());
        }
    };

    const folderPage = document.getElementById('page-folder');
    if (folderPage) {
        folderPage.addEventListener('dragover', (e) => {
            if (e.dataTransfer.types.includes('text/playlist-id')) {
                e.preventDefault();
                folderPage.classList.add('drag-over-folder-page');
            }
        });
        folderPage.addEventListener('dragleave', () => {
            folderPage.classList.remove('drag-over-folder-page');
        });
        folderPage.addEventListener('drop', async (e) => {
            e.preventDefault();
            folderPage.classList.remove('drag-over-folder-page');
            const playlistId = e.dataTransfer.getData('text/playlist-id');
            const folderId = window.location.pathname.split('/')[2];
            if (playlistId && folderId) {
                try {
                    const updatedFolder = await db.addPlaylistToFolder(folderId, playlistId);
                    await syncManager.syncUserFolder(updatedFolder, 'update');
                    window.dispatchEvent(new HashChangeEvent('hashchange'));
                    showNotification(`Added to ${updatedFolder.name}`);
                } catch (error) {
                    console.error('Failed to add playlist to folder:', error);
                    showNotification('Could Not Add the Playlist to This Folder. Try Again.', 'error');
                }
            }
        });
    }

    // Tabs of a page (search, library, podcasts, settings) show the panel named after the tab
    const TAB_PANEL_PREFIXES = {
        'page-library': 'library-tab-',
        'page-podcasts-browse': 'podcasts-tab-',
        'page-search': 'search-tab-',
        'page-settings': 'settings-tab-',
    };
    document.querySelectorAll('.page .search-tab, .settings-tab').forEach((tab) => {
        const page = tab.closest('.page');
        const prefix = TAB_PANEL_PREFIXES[page.id];
        if (!prefix) return;
        tab.setAttribute('aria-controls', `${prefix}${tab.dataset.tab}`);
        tab.addEventListener('click', () => {
            tab.parentElement.querySelectorAll('[role="tab"]').forEach((other) => {
                other.classList.toggle('active', other === tab);
                other.setAttribute('aria-selected', String(other === tab));
            });
            page.querySelectorAll('.search-tab-content, .settings-tab-content').forEach((panel) => {
                panel.classList.toggle('active', panel.id === `${prefix}${tab.dataset.tab}`);
            });

            if (tab.dataset.tab === 'local') updateLocalFilesSupportUI();
            if (page.id === 'page-settings') settingsUiState.setActiveTab(tab.dataset.tab);
            if (page.id === 'page-library') {
                document.getElementById('library-toolbar').hidden = ['tracks', 'local'].includes(tab.dataset.tab);
            }
        });
    });

    // Custom file pickers show the chosen file name next to their button
    document.addEventListener('change', (e) => {
        const name = e.target.closest?.('.file-picker')?.querySelector('.file-picker-name');
        if (name) name.textContent = e.target.files[0]?.name || 'No File Chosen';
    });

    // Tooltip for truncated text (desktop hover only)
    const canUseHoverTooltips = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    let tooltipEl = null;

    if (canUseHoverTooltips) {
        tooltipEl = document.getElementById('custom-tooltip');
        if (!tooltipEl) {
            tooltipEl = document.createElement('div');
            tooltipEl.id = 'custom-tooltip';
            document.body.appendChild(tooltipEl);
        }

        const updateTooltipPosition = (e) => {
            const x = e.clientX + 15;
            const y = e.clientY + 15;

            // Prevent going off-screen
            const rect = tooltipEl.getBoundingClientRect();
            const winWidth = window.innerWidth;
            const winHeight = window.innerHeight;

            let finalX = x;
            let finalY = y;

            if (x + rect.width > winWidth) {
                finalX = e.clientX - rect.width - 10;
            }

            if (y + rect.height > winHeight) {
                finalY = e.clientY - rect.height - 10;
            }

            // Ensure it stays within viewport
            if (finalX < 5) finalX = 5;
            if (finalY < 5) finalY = 5;
            if (finalX + rect.width > winWidth - 5) finalX = winWidth - rect.width - 5;
            if (finalY + rect.height > winHeight - 5) finalY = winHeight - rect.height - 5;

            tooltipEl.style.transform = `translate(${finalX}px, ${finalY}px)`;
            // Reset top/left to 0 since we use transform
            tooltipEl.style.top = '0';
            tooltipEl.style.left = '0';
        };

        document.body.addEventListener('mouseover', (e) => {
            const selector =
                '.card-title a, .card-subtitle, .track-title, .track-item-details .artist, .now-playing-bar .artist, .now-playing-bar .album, .pinned-item-name';
            const target = e.target.closest(selector);

            if (target && !e.target.closest('.served-quality-badge')) {
                // Remove native title if present to avoid double tooltip
                if (target.hasAttribute('title')) {
                    target.removeAttribute('title');
                }

                if (target.scrollWidth > target.clientWidth) {
                    tooltipEl.innerHTML = target.innerHTML.trim();
                    tooltipEl.classList.add('visible');
                    updateTooltipPosition(e);

                    const moveHandler = (moveEvent) => {
                        updateTooltipPosition(moveEvent);
                    };

                    const outHandler = () => {
                        tooltipEl.classList.remove('visible');
                        target.removeEventListener('mousemove', moveHandler);
                        target.removeEventListener('mouseleave', outHandler);
                        target.removeEventListener('click', outHandler);
                    };

                    target.addEventListener('mousemove', moveHandler);
                    target.addEventListener('mouseleave', outHandler);
                    target.addEventListener('click', outHandler);
                }
            }
        });
    }

    document.body.addEventListener('mouseover', (e) => {
        const box = e.target.closest('.now-playing-bar .title-text');
        if (!box || box.classList.contains('marquee')) return;
        const overflow = box.scrollWidth - box.clientWidth;
        if (overflow <= 2) return;
        box.style.setProperty('--marquee-dist', `-${overflow + 12}px`);
        box.style.setProperty('--marquee-time', `${Math.max(3, (overflow + 12) / 40)}s`);
        box.classList.add('marquee');
        box.addEventListener('mouseleave', () => box.classList.remove('marquee'), { once: true });
    });

    // Served-quality badge in the player bar: hover/focus/click shows the source and real format.
    let streamInfoTooltip = null;
    let pinnedStreamInfo = false;
    const showStreamInfo = (anchor) => {
        if (!streamInfoTooltip) {
            streamInfoTooltip = document.createElement('div');
            streamInfoTooltip.id = 'stream-info-tooltip';
            streamInfoTooltip.setAttribute('role', 'tooltip');
            document.body.appendChild(streamInfoTooltip);
        }
        streamInfoTooltip.innerHTML = anchor.dataset.streamInfo;
        streamInfoTooltip.classList.add('visible');

        const anchorRect = anchor.getBoundingClientRect();
        const ttW = streamInfoTooltip.offsetWidth;
        const ttH = streamInfoTooltip.offsetHeight;
        let left = anchorRect.left + anchorRect.width / 2 - ttW / 2;
        let top = anchorRect.top - ttH - 10;
        if (top < 8) top = anchorRect.bottom + 10;
        left = Math.max(8, Math.min(left, window.innerWidth - ttW - 8));
        streamInfoTooltip.style.left = `${Math.round(left)}px`;
        streamInfoTooltip.style.top = `${Math.round(top)}px`;
    };
    const hideStreamInfo = () => {
        pinnedStreamInfo = false;
        if (streamInfoTooltip) streamInfoTooltip.classList.remove('visible');
    };

    document.body.addEventListener('mouseover', (e) => {
        const anchor = e.target instanceof Element ? e.target.closest('.served-quality-badge') : null;
        if (anchor) showStreamInfo(anchor);
    });
    document.body.addEventListener('mouseout', (e) => {
        const anchor = e.target instanceof Element ? e.target.closest('.served-quality-badge') : null;
        if (anchor && !pinnedStreamInfo && !anchor.contains(e.relatedTarget)) hideStreamInfo();
    });
    document.body.addEventListener('focusin', (e) => {
        const anchor = e.target instanceof Element ? e.target.closest('.served-quality-badge') : null;
        if (anchor) showStreamInfo(anchor);
    });
    document.body.addEventListener('focusout', (e) => {
        if (e.target instanceof Element && e.target.closest('.served-quality-badge')) hideStreamInfo();
    });
    // Capture phase so the click doesn't also trigger the title's navigation.
    document.addEventListener(
        'click',
        (e) => {
            const anchor = e.target instanceof Element ? e.target.closest('.served-quality-badge') : null;
            if (!anchor) return;
            e.stopPropagation();
            if (pinnedStreamInfo) {
                hideStreamInfo();
            } else {
                showStreamInfo(anchor);
                pinnedStreamInfo = true;
            }
        },
        true
    );
    window.addEventListener('scroll', hideStreamInfo, true);

    // Hide tooltip and context menu on any click to be safe
    document.addEventListener('mousedown', (e) => {
        if (tooltipEl) {
            tooltipEl.classList.remove('visible');
        }
        if (!(e.target instanceof Element && e.target.closest('.served-quality-badge'))) hideStreamInfo();

        if (e.target instanceof Element && e.target.closest('.track-menu-btn, [data-action="card-menu"]')) return;
        const contextMenu = document.getElementById('context-menu');
        if (contextMenu && contextMenu.style.display === 'block' && !contextMenu.contains(e.target)) {
            contextMenu.style.display = 'none';
        }
    });
}
