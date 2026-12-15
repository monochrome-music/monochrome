import { db } from '../../db.js';
import { createPlaceholder, formatCount } from '../../utils.js';
import { showConfirmDialog } from '../components/index.js';
import { syncManager } from '../../accounts/pocketbase.js';
import { showNotification } from '../../notifications.js';

/** Library, folder, local files, and Recently Played pages. */
export const libraryPage = {
    async renderLibraryPage() {
        await this.showPage('library');
        this.setupLibraryToolbar();

        const tracksContainer = document.getElementById('library-tracks-container');
        const likedTracks = await db.getFavorites('track');
        document.getElementById('library-liked-tracks-toolbar').hidden = likedTracks.length === 0;
        if (likedTracks.length) {
            await this.renderListWithTracks(tracksContainer, likedTracks, true);
            this.setupTracklistSearch('library-liked-tracks-search', 'library-tracks-container');
        } else {
            tracksContainer.innerHTML = createPlaceholder(
                'No Liked Songs Yet. Use the Heart on Any Song to Save It Here.'
            );
        }

        await this.renderLibraryGrids();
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
        const byName = document.getElementById('library-sort-btn').dataset.sort === 'name';
        const nameOf = (item) => item.title || item.name || '';
        const timeOf = (item) => item.addedAt || item.createdAt || 0;
        const sort = (items) =>
            items.sort((a, b) => (byName ? nameOf(a).localeCompare(nameOf(b)) : timeOf(b) - timeOf(a)));
        const withType = (items, _type) => items.map((item) => ({ ...item, _type }));

        const inFolders = new Set(folders.flatMap((folder) => folder.playlists || []));
        this.renderCards(
            document.getElementById('library-playlists-container'),
            [
                ...sort(withType(folders, 'folder')),
                ...sort([
                    ...withType(
                        playlists.filter((playlist) => !inFolders.has(playlist.id)),
                        'user-playlist'
                    ),
                    ...withType(savedPlaylists, 'playlist'),
                    ...withType(mixes, 'mix'),
                ]),
            ],
            (item) => item._type,
            'No Playlists Yet. Use Create to Make or Import One.'
        );
        this.renderCards(
            document.getElementById('library-albums-container'),
            sort(albums),
            'album',
            'No Saved Albums Yet. Save an Album to Find It Here.'
        );
        this.renderCards(
            document.getElementById('library-artists-container'),
            sort(artists),
            'artist',
            'No Saved Artists Yet. Save an Artist to Find Them Here.'
        );
    },

    setupLibraryToolbar() {
        const page = document.getElementById('page-library');
        if (!page || page.dataset.toolbarBound) return;
        page.dataset.toolbarBound = 'true';

        const viewBtn = document.getElementById('library-view-btn');
        const sortBtn = document.getElementById('library-sort-btn');

        const applyViewMode = (mode) => {
            const isList = mode === 'list';
            page.classList.toggle('library-list-mode', isList);
            const label = isList ? 'Show as Grid' : 'Show as List';
            viewBtn.dataset.tooltip = label;
            viewBtn.setAttribute('aria-label', label);
            localStorage.setItem('libraryViewMode', mode);
        };
        applyViewMode(localStorage.getItem('libraryViewMode') || 'grid');
        viewBtn.addEventListener('click', () =>
            applyViewMode(page.classList.contains('library-list-mode') ? 'grid' : 'list')
        );

        const applySortMode = (mode) => {
            sortBtn.dataset.sort = mode;
            document.getElementById('library-sort-label').textContent = mode === 'name' ? 'A to Z' : 'Recently Added';
            localStorage.setItem('librarySortMode', mode);
        };
        applySortMode(localStorage.getItem('librarySortMode') || 'recent');
        sortBtn.addEventListener('click', () => {
            applySortMode(sortBtn.dataset.sort === 'name' ? 'recent' : 'name');
            this.renderLibraryGrids().catch(console.error);
        });
    },

    async renderLocalFiles() {
        const intro = document.getElementById('local-files-intro');
        const header = document.getElementById('local-files-header');
        const list = document.getElementById('local-files-list');
        const selectText = document.getElementById('select-local-folder-text');

        const handle = await db.getSetting('local_folder_handle');
        const files = (handle && window.localFilesCache) || [];
        intro.style.display = files.length ? 'none' : '';
        header.style.display = files.length ? '' : 'none';

        if (files.length) {
            document.getElementById('local-files-count').textContent = formatCount(files.length, 'Track');
            await this.renderListWithTracks(list, files, true);
            return;
        }

        list.innerHTML = '';
        selectText.textContent = handle ? `Load “${handle.name}”` : 'Select Music Folder';
        // After a reload the startup scan can be denied permission without a message, so try again here
        if (handle && !window.localFilesScanInProgress && !window.localFilesCache) {
            window.refreshLocalMediaFolder?.();
        }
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
            this.renderCards(
                container,
                playlists,
                'user-playlist',
                'This Folder Is Empty. Drag a Playlist Onto It in Your Library.'
            );
        } catch (error) {
            this.showDetailError('Folder', error, titleEl, [metaEl], container);
        }
    },

    async renderRecentPage() {
        await this.showPage('recent');
        const container = document.getElementById('recent-tracks-container');
        const clearBtn = document.getElementById('clear-history-btn');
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

            // Group by date
            const groups = {};
            const today = new Date().setHours(0, 0, 0, 0);
            const yesterday = new Date(today - 86400000).setHours(0, 0, 0, 0);

            history.forEach((item) => {
                const date = new Date(item.timestamp);
                const dayStart = new Date(date).setHours(0, 0, 0, 0);

                let label;
                if (dayStart === today) label = 'Today';
                else if (dayStart === yesterday) label = 'Yesterday';
                else
                    label = date.toLocaleDateString(undefined, {
                        weekday: 'long',
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                    });

                if (!groups[label]) groups[label] = [];
                groups[label].push(item);
            });

            container.innerHTML = '';

            for (const [label, tracks] of Object.entries(groups)) {
                const header = document.createElement('h2');
                header.className = 'track-list-group';
                header.textContent = label;

                container.appendChild(header);

                // Use a temporary container to render tracks and then move them
                const tempContainer = document.createElement('div');
                await this.renderListWithTracks(tempContainer, tracks, true);

                // Move children to main container
                while (tempContainer.firstChild) {
                    container.appendChild(tempContainer.firstChild);
                }
            }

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
};
