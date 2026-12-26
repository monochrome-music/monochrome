import { localLibrary } from '../../localLibrary.js';
import { createModal } from '../../modal.js';
import { showNotification } from '../../notifications.js';
import { playTracks } from '../../collectionActions.js';
import { escapeHtml, formatCount } from '../../text.js';
import { createPlaceholder } from '../../trackMarkup.js';
import { showAlertDialog } from '../components/index.js';
import { SVG_BIN, SVG_FOLDER_PLUS, SVG_RESET } from '../../icons.js';

const VIEW_KEY = 'monochrome-local-files-view';
const PAGE_SIZE = 200;
/** What each view of the tab lists, and the order it starts in. */
const VIEWS = {
    albums: { noun: 'Albums', orderLabel: 'Artist and Year' },
    artists: { noun: 'Artists', defaultSort: { field: 'title' } },
    tracks: { noun: 'Songs', orderLabel: 'Artist and Album' },
};
const byId = (id) => document.getElementById(id);

/** The Local Files tab of the library, and the dialog that manages its folders. */
export const localFilesPage = {
    setupLocalFiles() {
        const panel = byId('library-tab-local');
        if (panel.dataset.bound) return;
        panel.dataset.bound = 'true';

        const savedView = localStorage.getItem(VIEW_KEY);
        this._localFiles = { view: savedView in VIEWS ? savedView : 'albums', limit: PAGE_SIZE };
        byId('local-session-hint').hidden = localLibrary.canRememberFolders;
        byId('add-local-folder-btn').addEventListener('click', () => void this.addLocalFolder());
        byId('manage-local-folders-btn').addEventListener('click', () => this.openLocalFoldersDialog());
        byId('local-files-allow-btn').addEventListener('click', () => {
            localLibrary.rescan({ canAsk: true }).catch((error) => this.showLocalFolderError(error));
        });
        byId('play-local-btn').addEventListener('click', () => void playTracks(this.getShownLocalTracks()));
        byId('shuffle-local-btn').addEventListener(
            'click',
            () => void playTracks(this.getShownLocalTracks(), { shuffle: true })
        );

        panel.querySelectorAll('[data-local-view]').forEach((chip) => {
            chip.addEventListener('click', () => {
                this._localFiles.view = chip.dataset.localView;
                localStorage.setItem(VIEW_KEY, this._localFiles.view);
                void this.renderLocalFilesContent();
            });
        });
        byId('local-files-more-btn').addEventListener('click', () => {
            this._localFiles.limit += PAGE_SIZE;
            const controls = this.getListControls('local-files-content');
            void this.renderLocalFilesList(controls.shown, controls);
        });
    },

    /** Lets the person choose a folder, with a file field where the browser has no folder access. */
    async addLocalFolder() {
        try {
            if (localLibrary.canRememberFolders) {
                await localLibrary.pickFolder();
            } else {
                const input = byId('local-folder-input');
                input.value = '';
                input.onchange = () => {
                    localLibrary.addFiles([...input.files]).catch((error) => this.showLocalFolderError(error));
                };
                input.click();
            }
        } catch (error) {
            if (error.name !== 'AbortError') await this.showLocalFolderError(error);
        }
    },

    async showLocalFolderError(error) {
        console.error('Failed to read the music folder:', error);
        await showAlertDialog({
            title: 'Folder Not Opened',
            message: 'The Browser Could Not Read That Folder. Check That It Still Exists, Then Add It Again.',
        });
    },

    /** The songs behind the albums, artists, or songs that are listed, each one once and in the same order. */
    getShownLocalTracks() {
        const { shown } = this.getListControls('local-files-content');
        return this._localFiles.view === 'tracks' ? shown : [...new Set(shown.flatMap(({ tracks }) => tracks))];
    },

    /** Shows the current state of the library. Runs on every change, so the lists are only rebuilt for new content. */
    async renderLocalFiles() {
        if (this.currentPage !== 'library' || !this._localFiles) return;
        const { tracks, folders, progress, needsPermission } = localLibrary;
        byId('local-files-intro').hidden = folders.length > 0;
        byId('local-files-library').hidden = folders.length === 0 || (tracks.length === 0 && Boolean(progress));

        const canShowPermission = needsPermission && !progress;
        byId('local-files-status').hidden = !progress && !canShowPermission;
        byId('local-files-allow-btn').hidden = !canShowPermission;
        byId('local-files-status-text').textContent = progress
            ? progress.total
                ? `Reading “${progress.folder}”: ${progress.done.toLocaleString()} of ${formatCount(progress.total, 'Song')}`
                : `Looking for Music in “${progress.folder}”…`
            : 'Your Browser Needs Your Permission to Open Your Music Folders.';

        if (this._localFiles.shown === tracks && byId('local-files-content').childElementCount) return;
        await this.renderLocalFilesContent();
    },

    async renderLocalFilesContent() {
        const { view } = this._localFiles;
        this._localFiles.shown = localLibrary.tracks;
        this._localFiles.limit = PAGE_SIZE;
        await this.setupListControls('local-files-content', {
            key: `local-${view}`,
            items: localLibrary[view],
            isAlwaysShown: true,
            keepsQuery: true,
            ...VIEWS[view],
            render: (shown, controls) => this.renderLocalFilesList(shown, controls),
        });
    },

    async renderLocalFilesList(shown, { query }) {
        const { view, limit } = this._localFiles;
        const matches = query.trim() ? localLibrary.search(query) : localLibrary;
        document.querySelectorAll('[data-local-view]').forEach((chip) => {
            const isActive = chip.dataset.localView === view;
            chip.classList.toggle('active', isActive);
            chip.setAttribute('aria-pressed', String(isActive));
            const count = isActive ? shown.length : matches[chip.dataset.localView].length;
            chip.querySelector('.chip-count').textContent = count.toLocaleString();
        });
        ['play-local-btn', 'shuffle-local-btn'].forEach((id) => {
            byId(id).disabled = shown.length === 0;
        });

        const content = byId('local-files-content');
        byId('local-files-more-btn').hidden = shown.length <= limit;
        content.className = view === 'tracks' ? 'track-list' : 'card-grid';
        if (shown.length === 0) {
            content.innerHTML = createPlaceholder(
                'No Music Found in Your Folders. FLAC, MP3, M4A, AAC, OGG, Opus, and WAV Files Are Supported.'
            );
        } else if (view === 'tracks') {
            await this.renderListWithTracks(content, shown.slice(0, limit), true);
        } else {
            this.renderCards(content, shown.slice(0, limit), view === 'artists' ? 'artist' : 'album');
        }
    },

    openLocalFoldersDialog() {
        const list = document.createElement('div');
        list.className = 'row-list';
        const render = () => {
            list.hidden = localLibrary.folders.length === 0;
            list.innerHTML = localLibrary.folders
                .map(
                    ({ id, name, index, handle }) => `
                    <div class="local-folder-row">
                        <div>
                            <p class="local-folder-name">${escapeHtml(name)}</p>
                            <p class="form-hint">${formatCount(index.records.length, 'Song')}${handle ? '' : ' • Until You Reload the Page'}</p>
                        </div>
                        <button type="button" class="btn-icon" data-folder-id="${id}" aria-label="Remove ${escapeHtml(name)}" data-tooltip="Remove From Library">${SVG_BIN(18)}</button>
                    </div>`
                )
                .join('');
        };
        render();
        localLibrary.addEventListener('change', render);

        const buttons = document.createElement('div');
        buttons.className = 'modal-actions';
        buttons.innerHTML = `
            <button type="button" class="btn-secondary" data-action="rescan">${SVG_RESET(16)}<span>Look for Changes</span></button>
            <button type="button" class="btn-primary" data-action="add">${SVG_FOLDER_PLUS(16)}<span>Add Music Folder</span></button>`;
        const content = document.createElement('div');
        content.append(list, buttons);
        createModal({
            title: 'Music Folders',
            description: 'Removing a Folder Here Does Not Delete Any Files.',
            content,
            onClose: () => localLibrary.removeEventListener('change', render),
        });

        list.addEventListener('click', (event) => {
            const { folderId } = event.target.closest('[data-folder-id]')?.dataset || {};
            if (folderId) void localLibrary.removeFolder(folderId);
        });
        buttons.querySelector('[data-action="add"]').addEventListener('click', () => void this.addLocalFolder());
        buttons.querySelector('[data-action="rescan"]').addEventListener('click', async (event) => {
            const button = event.currentTarget;
            button.disabled = true;
            try {
                await localLibrary.rescan({ canAsk: true });
                showNotification('Your Music Folders Are Up to Date.');
            } catch (error) {
                await this.showLocalFolderError(error);
            } finally {
                button.disabled = false;
            }
        });
    },
};
