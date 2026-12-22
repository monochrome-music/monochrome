import { db } from '../../db.js';
import { formatCount } from '../../text.js';
import { createPlaceholder } from '../../trackMarkup.js';
import { showConfirmDialog } from '../components/index.js';
import { syncManager } from '../../accounts/pocketbase.js';
import { showNotification } from '../../notifications.js';
import { SVG_LAYOUT_GRID, SVG_LAYOUT_LIST } from '../../icons.js';

const BY_DATE = { field: 'added', isDescending: true };

/** Library, folder, local files, and Recently Played pages. */
export const libraryPage = {
    async renderLibraryPage() {
        await this.showPage('library');

        const tracksContainer = document.getElementById('library-tracks-container');
        const likedTracks = await db.getFavorites('track');
        document.getElementById('library-liked-tracks-toolbar').hidden = likedTracks.length === 0;
        if (likedTracks.length) {
            await this.setupListControls('library-tracks-container', {
                key: 'library-tracks',
                items: likedTracks,
                noun: 'Liked Songs',
                orderLabel: 'Liked Order',
                render: (shown) => this.renderListWithTracks(tracksContainer, shown, true),
            });
        } else {
            this.getListControls('library-tracks-container')?.hide();
            tracksContainer.innerHTML = createPlaceholder(
                'No Liked Songs Yet. Use the Heart on Any Song to Save It Here.'
            );
        }

        await this.renderLibraryGrids();
        this.setupLocalFiles();
        await this.renderLocalFiles();
    },

    async renderLibraryGrids() {
        const [albums, artists, savedPlaylists, mixes, folders, playlists] = await Promise.all([
            db.getFavorites('album'),
            db.getFavorites('artist'),
            db.getFavorites('playlist'),
            db.getFavorites('mix'),
            db.getFolders(),
            db.getPlaylists(),
        ]);
        const withType = (items, _type) => items.map((item) => ({ ...item, _type }));
        const inFolders = new Set(folders.flatMap((folder) => folder.playlists || []));
        const lists = [
            {
                name: 'playlists',
                noun: 'Playlists',
                items: [
                    ...withType(folders, 'folder'),
                    ...withType(
                        playlists.filter((playlist) => !inFolders.has(playlist.id)),
                        'user-playlist'
                    ),
                    ...withType(savedPlaylists, 'playlist'),
                    ...withType(mixes, 'mix'),
                ],
                type: (item) => item._type,
                emptyText: 'No Playlists Yet. Use Create to Make or Import One.',
            },
            {
                name: 'albums',
                noun: 'Albums',
                items: albums,
                type: 'album',
                emptyText: 'No Saved Albums Yet. Save an Album to Find It Here.',
            },
            {
                name: 'artists',
                noun: 'Artists',
                items: artists,
                type: 'artist',
                emptyText: 'No Saved Artists Yet. Save an Artist to Find Them Here.',
            },
        ];
        for (const { name, noun, items, type, emptyText } of lists) {
            const containerId = `library-${name}-container`;
            const controls = await this.setupListControls(containerId, {
                key: `library-${name}`,
                items,
                noun,
                defaultSort: BY_DATE,
                render: (shown) => {
                    // Folders stay on top in every order
                    const isFolder = (item) => item._type === 'folder';
                    const ordered = [...shown.filter(isFolder), ...shown.filter((item) => !isFolder(item))];
                    this.renderCards(document.getElementById(containerId), ordered, type, emptyText);
                },
            });
            this.addLibraryViewButton(controls.host);
        }
    },

    /** Adds the switch between grid and list to a library toolbar. All of them share one setting. */
    addLibraryViewButton(toolbar) {
        if (toolbar.querySelector('.library-view-btn')) return;
        const page = document.getElementById('page-library');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn-icon library-view-btn';
        button.innerHTML =
            SVG_LAYOUT_LIST(20, { class: 'view-icon-list' }) + SVG_LAYOUT_GRID(20, { class: 'view-icon-grid' });
        toolbar.append(button);

        const applyMode = (mode) => {
            page.classList.toggle('library-list-mode', mode === 'list');
            const label = mode === 'list' ? 'Show as Grid' : 'Show as List';
            page.querySelectorAll('.library-view-btn').forEach((other) => {
                other.dataset.tooltip = label;
                other.setAttribute('aria-label', label);
            });
        };
        applyMode(localStorage.getItem('libraryViewMode') || 'grid');
        button.addEventListener('click', () => {
            const mode = page.classList.contains('library-list-mode') ? 'grid' : 'list';
            localStorage.setItem('libraryViewMode', mode);
            applyMode(mode);
        });
    },

    async renderFolderPage(folderId) {
        await this.showPage('folder');
        const imageEl = document.getElementById('folder-detail-image');
        const titleEl = document.getElementById('folder-detail-title');
        const metaEl = document.getElementById('folder-detail-meta');
        const container = document.getElementById('folder-detail-container');

        this.showDetailSkeleton(imageEl, titleEl, [metaEl]);
        container.innerHTML = this.createSkeletonCards(4);

        try {
            const folder = await db.getFolder(folderId);
            if (!folder) throw new Error('Folder not found');

            imageEl.onerror = () => {
                imageEl.onerror = null;
                imageEl.src = '/images/folder_placeholder.svg';
            };
            imageEl.src = folder.cover || '/images/folder_placeholder.svg';
            titleEl.textContent = folder.name;

            const playlists = (await Promise.all((folder.playlists || []).map((id) => db.getPlaylist(id)))).filter(
                Boolean
            );
            metaEl.textContent = formatCount(playlists.length, 'Playlist');
            await this.setupListControls('folder-detail-container', {
                key: 'folder',
                items: playlists,
                noun: 'Playlists',
                orderLabel: 'Folder Order',
                render: (shown) =>
                    this.renderCards(
                        container,
                        shown,
                        'user-playlist',
                        'This Folder Is Empty. Drag a Playlist Onto It in Your Library.'
                    ),
            });
        } catch (error) {
            this.showDetailError('Folder', error, titleEl, [metaEl], container);
        }
    },

    async renderRecentPage() {
        await this.showPage('recent');
        const container = document.getElementById('recent-tracks-container');
        const clearBtn = document.getElementById('clear-history-btn');
        this.hideListControls(document.getElementById('page-recent'));
        container.innerHTML = this.createSkeletonTracks(10, true);

        try {
            const history = await db.getHistory();

            // Show/hide clear button based on whether there's history
            if (clearBtn) {
                clearBtn.style.display = history.length > 0 ? '' : 'none';
            }

            if (history.length === 0) {
                container.innerHTML = createPlaceholder('Nothing Here Yet. Songs You Play Are Listed by Day.');
                return;
            }

            await this.setupListControls('recent-tracks-container', {
                key: 'recent',
                items: history,
                noun: 'Songs',
                orderLabel: 'Last Played',
                render: (shown, { sort }) =>
                    sort.field === 'order'
                        ? this.renderTracksByDay(container, shown)
                        : this.renderListWithTracks(container, shown, true),
            });

            // Setup clear button handler
            if (clearBtn) {
                clearBtn.onclick = async () => {
                    if (
                        await showConfirmDialog({
                            title: 'Clear Listening History',
                            message: 'Every Song in Recently Played Is Removed. This Cannot Be Undone.',
                            confirmLabel: 'Clear History',
                            isDanger: true,
                        })
                    ) {
                        try {
                            await db.clearHistory();
                            await syncManager.clearHistory();
                            this.hideListControls(document.getElementById('page-recent'));
                            container.innerHTML = createPlaceholder(
                                'Nothing Here Yet. Songs You Play Are Listed by Day.'
                            );
                            clearBtn.style.display = 'none';
                        } catch (err) {
                            console.error('Failed to clear history:', err);
                            showNotification('Could Not Clear Your History. Try Again.', 'error');
                        }
                    }
                };
            }
        } catch (error) {
            console.error('Failed to load history:', error);
            container.innerHTML = createPlaceholder('Your History Did Not Load. Reload the Page to Try Again.');
            if (clearBtn) clearBtn.style.display = 'none';
        }
    },

    /** Lists played songs under a heading for each day. */
    async renderTracksByDay(container, tracks) {
        const today = new Date().setHours(0, 0, 0, 0);
        const yesterday = new Date(today - 86400000).setHours(0, 0, 0, 0);
        const days = new Map();
        for (const track of tracks) {
            const day = new Date(track.timestamp).setHours(0, 0, 0, 0);
            if (!days.has(day)) days.set(day, []);
            days.get(day).push(track);
        }

        container.innerHTML = '';
        for (const [day, dayTracks] of days) {
            const header = document.createElement('h2');
            header.className = 'track-list-group';
            header.textContent =
                day === today
                    ? 'Today'
                    : day === yesterday
                      ? 'Yesterday'
                      : new Date(day).toLocaleDateString(undefined, {
                            weekday: 'long',
                            year: 'numeric',
                            month: 'long',
                            day: 'numeric',
                        });
            container.append(header);
            await this.renderListWithTracks(container, dayTracks, true, true);
        }
    },
};
