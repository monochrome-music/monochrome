// js/settings/instancesAndData.js
import {
    playlistSettings,
    settingsUiState,
    pwaUpdateSettings,
    contentBlockingSettings,
    analyticsSettings,
} from '../storage.js';
import { db } from '../db.js';
import { authManager } from '../accounts/auth.js';
import { syncManager } from '../accounts/pocketbase.js';
import { modernSettings } from '../ModernSettings.js';
import { escapeHtml } from '../utils.js';
import { showAlertDialog, showConfirmDialog, showPromptDialog, showToast } from '../ui/components/index.js';

export async function initializeInstancesAndDataSettings({ api, ui }) {
    // Filename template setting
    const filenameTemplate = document.getElementById('filename-template');
    if (filenameTemplate) {
        filenameTemplate.value = modernSettings.filenameTemplate;
        filenameTemplate.addEventListener('change', (e) => {
            modernSettings.filenameTemplate = String(e.target.value);
        });
    }

    // ZIP folder template
    const zipFolderTemplate = document.getElementById('zip-folder-template');
    if (zipFolderTemplate) {
        zipFolderTemplate.value = modernSettings.folderTemplate;
        zipFolderTemplate.addEventListener('change', (e) => {
            modernSettings.folderTemplate = String(e.target.value);
        });
    }

    // Playlist file generation settings
    const generateM3UToggle = document.getElementById('generate-m3u-toggle');
    if (generateM3UToggle) {
        generateM3UToggle.checked = playlistSettings.shouldGenerateM3U();
        generateM3UToggle.addEventListener('change', (e) => {
            playlistSettings.setGenerateM3U(e.target.checked);
        });
    }

    const generateM3U8Toggle = document.getElementById('generate-m3u8-toggle');
    if (generateM3U8Toggle) {
        generateM3U8Toggle.checked = playlistSettings.shouldGenerateM3U8();
        generateM3U8Toggle.addEventListener('change', (e) => {
            playlistSettings.setGenerateM3U8(e.target.checked);
        });
    }

    const generateCUEtoggle = document.getElementById('generate-cue-toggle');
    if (generateCUEtoggle) {
        generateCUEtoggle.checked = playlistSettings.shouldGenerateCUE();
        generateCUEtoggle.addEventListener('change', (e) => {
            playlistSettings.setGenerateCUE(e.target.checked);
        });
    }

    const generateNFOtoggle = document.getElementById('generate-nfo-toggle');
    if (generateNFOtoggle) {
        generateNFOtoggle.checked = playlistSettings.shouldGenerateNFO();
        generateNFOtoggle.addEventListener('change', (e) => {
            playlistSettings.setGenerateNFO(e.target.checked);
        });
    }

    const generateJSONtoggle = document.getElementById('generate-json-toggle');
    if (generateJSONtoggle) {
        generateJSONtoggle.checked = playlistSettings.shouldGenerateJSON();
        generateJSONtoggle.addEventListener('change', (e) => {
            playlistSettings.setGenerateJSON(e.target.checked);
        });
    }

    const relativePathsToggle = document.getElementById('relative-paths-toggle');
    if (relativePathsToggle) {
        relativePathsToggle.checked = playlistSettings.shouldUseRelativePaths();
        relativePathsToggle.addEventListener('change', (e) => {
            playlistSettings.setUseRelativePaths(e.target.checked);
        });
    }

    const separateDiscsZipToggle = document.getElementById('separate-discs-zip-toggle');
    if (separateDiscsZipToggle) {
        separateDiscsZipToggle.checked = playlistSettings.shouldSeparateDiscsInZip();
        separateDiscsZipToggle.addEventListener('change', (e) => {
            playlistSettings.setSeparateDiscsInZip(e.target.checked);
        });
    }

    // API settings
    document.getElementById('refresh-speed-test-btn')?.addEventListener('click', async () => {
        const btn = document.getElementById('refresh-speed-test-btn');
        const originalText = btn.textContent;
        btn.textContent = 'Testing...';
        btn.disabled = true;

        try {
            await api.settings.refreshInstances();
            ui.renderApiSettings();
            btn.textContent = 'Done!';
            setTimeout(() => {
                btn.textContent = originalText;
                btn.disabled = false;
            }, 1500);
        } catch (error) {
            console.error('Failed to refresh speed tests:', error);
            btn.textContent = 'Error';
            setTimeout(() => {
                btn.textContent = originalText;
                btn.disabled = false;
            }, 1500);
        }
    });

    document.getElementById('api-instance-list')?.addEventListener('click', async (e) => {
        const button = e.target.closest('button');
        if (!button) return;

        const li = button.closest('li');
        const type = button.dataset.type || li?.dataset.type || 'api';

        if (button.classList.contains('add-instance')) {
            const url = await showPromptDialog({
                title: `Add custom ${type === 'api' ? 'API' : 'streaming'} instance`,
                label: 'Instance URL',
                placeholder: 'https://my-instance.com',
                confirmLabel: 'Add',
            });
            if (url && url.trim()) {
                let formattedUrl = url.trim();
                if (!formattedUrl.startsWith('http')) {
                    formattedUrl = 'https://' + formattedUrl;
                }
                api.settings.addUserInstance(type, formattedUrl);
                ui.renderApiSettings();
            }
            return;
        }

        if (button.classList.contains('delete-instance')) {
            const url = li.dataset.url;
            if (
                url &&
                (await showConfirmDialog({
                    title: 'Delete custom instance',
                    message: `Remove ${url} from your instance list?`,
                    confirmLabel: 'Delete',
                    isDanger: true,
                }))
            ) {
                api.settings.removeUserInstance(type, url);
                ui.renderApiSettings();
            }
            return;
        }

        const index = parseInt(li?.dataset.index, 10);
        if (isNaN(index)) return;

        const instances = await api.settings.getInstances(type);

        if (button.classList.contains('move-up') && index > 0) {
            [instances[index], instances[index - 1]] = [instances[index - 1], instances[index]];
        } else if (button.classList.contains('move-down') && index < instances.length - 1) {
            [instances[index], instances[index + 1]] = [instances[index + 1], instances[index]];
        }

        api.settings.saveInstances(instances, type);
        ui.renderApiSettings();
    });

    document.getElementById('clear-cache-btn')?.addEventListener('click', async () => {
        const btn = document.getElementById('clear-cache-btn');
        const originalText = btn.textContent;
        btn.textContent = 'Clearing...';
        btn.disabled = true;

        try {
            await api.clearCache();
            btn.textContent = 'Cleared!';
            setTimeout(() => {
                btn.textContent = originalText;
                btn.disabled = false;
                if (window.location.hash.includes('settings')) {
                    ui.renderApiSettings();
                }
            }, 1500);
        } catch (error) {
            console.error('Failed to clear cache:', error);
            btn.textContent = 'Error';
            setTimeout(() => {
                btn.textContent = originalText;
                btn.disabled = false;
            }, 1500);
        }
    });

    document.getElementById('auth-clear-cloud-btn')?.addEventListener('click', async () => {
        if (
            await showConfirmDialog({
                title: 'Clear cloud data',
                message: 'Are you sure you want to delete all your data from the cloud? This cannot be undone.',
                confirmLabel: 'Clear cloud data',
                isDanger: true,
            })
        ) {
            try {
                await syncManager.clearCloudData();
                await showAlertDialog({ title: 'Cloud data cleared', message: 'All cloud data has been deleted.' });
                await authManager.signOut();
            } catch (error) {
                console.error('Failed to clear cloud data:', error);
                showToast('Failed to clear cloud data: ' + error.message, 'error');
            }
        }
    });

    // Backup & Restore
    document.getElementById('export-library-btn')?.addEventListener('click', async () => {
        const data = await db.exportData();
        const blob = new Blob([JSON.stringify(data, null, 2)], {
            type: 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `monochrome-library-${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
    });

    const importInput = document.getElementById('import-library-input');
    document.getElementById('import-library-btn')?.addEventListener('click', () => {
        importInput.click();
    });

    importInput?.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const data = JSON.parse(event.target.result);
                await db.importData(data, true);
                await showAlertDialog({
                    title: 'Library imported',
                    message: 'Your library has been imported. Reload the app to apply all updates.',
                    confirmLabel: 'Reload',
                });
                window.location.reload();
            } catch (err) {
                console.error('Import failed:', err);
                showToast('Failed to import library. Please check the file format.', 'error');
            }
        };
        reader.readAsText(file);
    });

    // Export All Settings
    document.getElementById('export-settings-btn')?.addEventListener('click', () => {
        const settingsToExport = {};
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('monochrome-')) {
                try {
                    settingsToExport[key] = JSON.parse(localStorage.getItem(key));
                } catch {
                    settingsToExport[key] = localStorage.getItem(key);
                }
            }
        }
        const blob = new Blob([JSON.stringify(settingsToExport, null, 2)], {
            type: 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `monochrome-settings-${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
    });

    // Import All Settings
    const settingsImportInput = document.getElementById('import-settings-input');
    document.getElementById('import-settings-btn')?.addEventListener('click', () => {
        settingsImportInput.click();
    });

    settingsImportInput?.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const settingsToImport = JSON.parse(event.target.result);
                for (const [key, value] of Object.entries(settingsToImport)) {
                    if (key.startsWith('monochrome-')) {
                        localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
                    }
                }
                await showAlertDialog({
                    title: 'Settings imported',
                    message: 'Settings imported. Reload the app to apply all changes.',
                    confirmLabel: 'Reload',
                });
                window.location.reload();
            } catch (err) {
                console.error('Import failed:', err);
                showToast('Failed to import settings. Please check the file format.', 'error');
            }
        };
        reader.readAsText(file);
    });

    const customDbBtn = document.getElementById('custom-db-btn');
    const customDbModal = document.getElementById('custom-db-modal');
    const customPbUrlInput = document.getElementById('custom-pb-url');
    const customAppwriteEndpointInput = document.getElementById('custom-appwrite-endpoint');
    const customDbSaveBtn = document.getElementById('custom-db-save');
    const customDbResetBtn = document.getElementById('custom-db-reset');
    const customDbCancelBtn = document.getElementById('custom-db-cancel');

    if (customDbBtn && customDbModal) {
        const authFromEnv = !!(window.__AUTH_URL__ || window.__APPWRITE_ENDPOINT__);
        const pbFromEnv = !!window.__POCKETBASE_URL__;

        // Hide entire setting if both are server-configured
        if (authFromEnv && pbFromEnv) {
            const settingItem = customDbBtn.closest('.setting-item');
            if (settingItem) settingItem.style.display = 'none';
        }

        // Hide individual fields in the modal
        if (pbFromEnv && customPbUrlInput) customPbUrlInput.closest('div[style]').style.display = 'none';
        if (authFromEnv && customAppwriteEndpointInput)
            customAppwriteEndpointInput.closest('div[style]').style.display = 'none';

        customDbBtn.addEventListener('click', () => {
            const pbUrl = localStorage.getItem('monochrome-pocketbase-url') || '';
            const authEndpoint =
                localStorage.getItem('monochrome-auth-url') ||
                localStorage.getItem('monochrome-appwrite-endpoint') ||
                '';

            if (!pbFromEnv && customPbUrlInput) customPbUrlInput.value = pbUrl;
            if (!authFromEnv && customAppwriteEndpointInput) customAppwriteEndpointInput.value = authEndpoint;

            customDbModal.classList.add('active');
        });

        const closeCustomDbModal = () => {
            customDbModal.classList.remove('active');
        };

        customDbCancelBtn.addEventListener('click', closeCustomDbModal);
        customDbModal.querySelector('.modal-overlay').addEventListener('click', closeCustomDbModal);

        customDbSaveBtn.addEventListener('click', async () => {
            if (!pbFromEnv && customPbUrlInput) {
                const pbUrl = customPbUrlInput.value.trim();
                if (pbUrl) {
                    localStorage.setItem('monochrome-pocketbase-url', pbUrl);
                } else {
                    localStorage.removeItem('monochrome-pocketbase-url');
                }
            }

            if (!authFromEnv) {
                const endpoint = customAppwriteEndpointInput?.value.trim();

                if (endpoint) {
                    localStorage.setItem('monochrome-auth-url', endpoint);
                } else {
                    localStorage.removeItem('monochrome-auth-url');
                }
                // cleanup legacy appwrite keys
                localStorage.removeItem('monochrome-appwrite-endpoint');
                localStorage.removeItem('monochrome-appwrite-project');
            }

            await showAlertDialog({
                title: 'Settings saved',
                message: 'Custom database settings saved. Reload to apply.',
                confirmLabel: 'Reload',
            });
            window.location.reload();
        });

        customDbResetBtn.addEventListener('click', async () => {
            if (
                await showConfirmDialog({
                    title: 'Reset custom database',
                    message: 'Reset custom database settings to default?',
                    confirmLabel: 'Reset',
                    isDanger: true,
                })
            ) {
                localStorage.removeItem('monochrome-pocketbase-url');
                localStorage.removeItem('monochrome-auth-url');
                localStorage.removeItem('monochrome-appwrite-endpoint');
                localStorage.removeItem('monochrome-appwrite-project');
                await showAlertDialog({
                    title: 'Settings reset',
                    message: 'Custom database settings cleared. Reload to apply.',
                    confirmLabel: 'Reload',
                });
                window.location.reload();
            }
        });
    }

    // PWA Auto-Update Toggle
    const pwaAutoUpdateToggle = document.getElementById('pwa-auto-update-toggle');
    if (pwaAutoUpdateToggle) {
        pwaAutoUpdateToggle.checked = pwaUpdateSettings.isAutoUpdateEnabled();
        pwaAutoUpdateToggle.addEventListener('change', (e) => {
            pwaUpdateSettings.setAutoUpdateEnabled(e.target.checked);
        });
    }

    // Analytics Toggle
    const analyticsToggle = document.getElementById('analytics-toggle');
    if (analyticsToggle) {
        analyticsToggle.checked = analyticsSettings.isEnabled();
        analyticsToggle.addEventListener('change', (e) => {
            analyticsSettings.setEnabled(e.target.checked);
        });
    }

    // Reset Local Data Button
    const resetLocalDataBtn = document.getElementById('reset-local-data-btn');
    if (resetLocalDataBtn) {
        resetLocalDataBtn.addEventListener('click', async () => {
            if (
                await showConfirmDialog({
                    title: 'Reset local data',
                    message: 'This will clear all local data including settings, cache, and library. Cloud-synced data will not be affected.',
                    confirmLabel: 'Reset local data',
                    isDanger: true,
                })
            ) {
                try {
                    localStorage.setItem('monochrome-reset-pending', '1');
                    window.location.reload();
                } catch (error) {
                    console.error('Failed to reset local data:', error);
                    showToast('Failed to reset local data: ' + error.message, 'error');
                }
            }
        });
    }


    setupSettingsSearch();
    initializeBlockedContentManager();
}

function setupSettingsSearch() {
    const searchInput = document.getElementById('settings-search-input');
    if (!searchInput) return;

    // Setup clear button
    const clearBtn = searchInput.parentElement.querySelector('.search-clear-btn');
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            searchInput.value = '';
            searchInput.dispatchEvent(new Event('input'));
            searchInput.focus();
        });
    }

    // Show/hide clear button based on input
    const updateClearButton = () => {
        if (clearBtn) {
            clearBtn.style.display = searchInput.value ? 'flex' : 'none';
        }
    };

    searchInput.addEventListener('input', () => {
        updateClearButton();
        filterSettings((searchInput.value || '').toLowerCase().trim());
    });

    searchInput.addEventListener('focus', updateClearButton);
}

function filterSettings(query) {
    const settingsPage = document.getElementById('page-settings');
    if (!settingsPage) return;

    const allTabContents = settingsPage.querySelectorAll('.settings-tab-content');
    const allTabs = settingsPage.querySelectorAll('.settings-tab');

    if (!query) {
        // Reset: show saved active tab
        allTabContents.forEach((content) => {
            content.classList.remove('active');
        });
        allTabs.forEach((tab) => {
            tab.classList.remove('active');
        });

        // Restore saved tab as active
        const savedTabName = settingsUiState.getActiveTab();
        const savedTab = document.querySelector(`.settings-tab[data-tab="${savedTabName}"]`);
        const savedContent = document.getElementById(`settings-tab-${savedTabName}`);
        if (savedTab && savedContent) {
            savedTab.classList.add('active');
            savedContent.classList.add('active');
        } else if (allTabs[0] && allTabContents[0]) {
            // Fallback to first tab if saved tab not found
            allTabs[0].classList.add('active');
            allTabContents[0].classList.add('active');
        }

        // Show all settings groups and items
        const allGroups = settingsPage.querySelectorAll('.settings-group');
        const allItems = settingsPage.querySelectorAll('.setting-item');
        allGroups.forEach((group) => (group.style.display = ''));
        allItems.forEach((item) => (item.style.display = ''));
        return;
    }

    // When searching, show all tabs' content
    allTabContents.forEach((content) => {
        content.classList.add('active');
    });
    allTabs.forEach((tab) => {
        tab.classList.remove('active');
    });

    // Search through all settings
    const allGroups = settingsPage.querySelectorAll('.settings-group');

    allGroups.forEach((group) => {
        const items = group.querySelectorAll('.setting-item');
        let hasMatch = false;

        items.forEach((item) => {
            const label = item.querySelector('.label');
            const description = item.querySelector('.description');

            const labelText = label?.textContent?.toLowerCase() || '';
            const descriptionText = description?.textContent?.toLowerCase() || '';

            const matches = labelText.includes(query) || descriptionText.includes(query);

            if (matches) {
                item.style.display = '';
                hasMatch = true;
            } else {
                item.style.display = 'none';
            }
        });

        // Show/hide group based on whether it has any visible items
        group.style.display = hasMatch ? '' : 'none';
    });
}

function initializeBlockedContentManager() {
    const manageBtn = document.getElementById('manage-blocked-btn');
    const clearAllBtn = document.getElementById('clear-all-blocked-btn');
    const blockedListContainer = document.getElementById('blocked-content-list');
    const blockedArtistsList = document.getElementById('blocked-artists-list');
    const blockedAlbumsList = document.getElementById('blocked-albums-list');
    const blockedTracksList = document.getElementById('blocked-tracks-list');
    const blockedArtistsSection = document.getElementById('blocked-artists-section');
    const blockedAlbumsSection = document.getElementById('blocked-albums-section');
    const blockedTracksSection = document.getElementById('blocked-tracks-section');
    const blockedEmptyMessage = document.getElementById('blocked-empty-message');

    if (!manageBtn || !blockedListContainer) return;

    function renderBlockedLists() {
        const artists = contentBlockingSettings.getBlockedArtists();
        const albums = contentBlockingSettings.getBlockedAlbums();
        const tracks = contentBlockingSettings.getBlockedTracks();
        const totalCount = artists.length + albums.length + tracks.length;

        // Update manage button text
        manageBtn.textContent = totalCount > 0 ? `Manage (${totalCount})` : 'Manage';

        // Show/hide clear all button
        if (clearAllBtn) {
            clearAllBtn.style.display = totalCount > 0 ? 'inline-block' : 'none';
        }

        // Show/hide sections
        blockedArtistsSection.style.display = artists.length > 0 ? 'block' : 'none';
        blockedAlbumsSection.style.display = albums.length > 0 ? 'block' : 'none';
        blockedTracksSection.style.display = tracks.length > 0 ? 'block' : 'none';
        blockedEmptyMessage.style.display = totalCount === 0 ? 'block' : 'none';

        // Render artists
        if (blockedArtistsList) {
            blockedArtistsList.innerHTML = artists
                .map(
                    (artist) => `
                <li data-id="${artist.id}" data-type="artist">
                    <div class="item-info">
                        <div class="item-name">${escapeHtml(artist.name)}</div>
                        <div class="item-meta">${new Date(artist.blockedAt).toLocaleDateString()}</div>
                    </div>
                    <button class="unblock-btn" data-id="${artist.id}" data-type="artist">Unblock</button>
                </li>
            `
                )
                .join('');
        }

        // Render albums
        if (blockedAlbumsList) {
            blockedAlbumsList.innerHTML = albums
                .map(
                    (album) => `
                <li data-id="${album.id}" data-type="album">
                    <div class="item-info">
                        <div class="item-name">${escapeHtml(album.title)}</div>
                        <div class="item-meta">${escapeHtml(album.artist || 'Unknown Artist')} • ${new Date(album.blockedAt).toLocaleDateString()}</div>
                    </div>
                    <button class="unblock-btn" data-id="${album.id}" data-type="album">Unblock</button>
                </li>
            `
                )
                .join('');
        }

        // Render tracks
        if (blockedTracksList) {
            blockedTracksList.innerHTML = tracks
                .map(
                    (track) => `
                <li data-id="${track.id}" data-type="track">
                    <div class="item-info">
                        <div class="item-name">${escapeHtml(track.title)}</div>
                        <div class="item-meta">${escapeHtml(track.artist || 'Unknown Artist')} • ${new Date(track.blockedAt).toLocaleDateString()}</div>
                    </div>
                    <button class="unblock-btn" data-id="${track.id}" data-type="track">Unblock</button>
                </li>
            `
                )
                .join('');
        }

        // Add unblock button handlers
        blockedListContainer.querySelectorAll('.unblock-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = btn.dataset.id;
                const type = btn.dataset.type;

                if (type === 'artist') {
                    contentBlockingSettings.unblockArtist(id);
                } else if (type === 'album') {
                    contentBlockingSettings.unblockAlbum(id);
                } else if (type === 'track') {
                    contentBlockingSettings.unblockTrack(id);
                }

                renderBlockedLists();
            });
        });
    }

    // Toggle blocked list visibility
    manageBtn.addEventListener('click', () => {
        const isVisible = blockedListContainer.style.display !== 'none';
        blockedListContainer.style.display = isVisible ? 'none' : 'block';
        if (!isVisible) {
            renderBlockedLists();
        }
    });

    // Clear all blocked content
    if (clearAllBtn) {
        clearAllBtn.addEventListener('click', async () => {
            if (
                await showConfirmDialog({
                    title: 'Unblock all content',
                    message: 'Are you sure you want to unblock all artists, albums, and tracks?',
                    confirmLabel: 'Unblock all',
                    isDanger: true,
                })
            ) {
                contentBlockingSettings.clearAllBlocked();
                renderBlockedLists();
            }
        });
    }

    // Initial render
    renderBlockedLists();
}
