// js/settings/instancesAndData.js
import { downloadTextFile } from '../fileDownload.ts';
import { showNotification } from '../notifications.js';
import {
    playlistSettings,
    settingsUiState,
    pwaUpdateSettings,
    contentBlockingSettings,
    analyticsSettings,
    sourceLockSettings,
} from '../storage.js';
import { db } from '../db.js';
import { authManager } from '../accounts/auth.js';
import { syncManager } from '../accounts/pocketbase.js';
import { modernSettings } from '../ModernSettings.js';
import { setButtonLabel } from '../buttonLabel.js';
import { escapeHtml } from '../text.js';
import { showAlertDialog, showConfirmDialog, showPromptDialog } from '../ui/components/index.js';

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
        const label = btn.querySelector('span');
        const originalText = label.textContent;
        label.textContent = 'Testing…';
        btn.disabled = true;

        try {
            await api.settings.refreshInstances();
            ui.renderApiSettings();
            label.textContent = 'Refreshed';
            setTimeout(() => {
                label.textContent = originalText;
                btn.disabled = false;
            }, 1500);
        } catch (error) {
            console.error('Failed to refresh speed tests:', error);
            label.textContent = 'Error';
            setTimeout(() => {
                label.textContent = originalText;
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
                title: `Add ${type === 'api' ? 'Catalog' : 'Streaming'} Server`,
                label: 'Server URL',
                placeholder: 'https://music.example.com',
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
                    title: 'Remove Server',
                    message: `Remove ${url} From Your Server List?`,
                    confirmLabel: 'Remove',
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
        const label = btn.querySelector('span');
        const originalText = label.textContent;
        label.textContent = 'Clearing…';
        btn.disabled = true;

        try {
            await api.clearCache();
            label.textContent = 'Cleared';
            setTimeout(() => {
                label.textContent = originalText;
                btn.disabled = false;
                if (window.location.hash.includes('settings')) {
                    ui.renderApiSettings();
                }
            }, 1500);
        } catch (error) {
            console.error('Failed to clear cache:', error);
            label.textContent = 'Error';
            setTimeout(() => {
                label.textContent = originalText;
                btn.disabled = false;
            }, 1500);
        }
    });

    document.getElementById('auth-clear-cloud-btn')?.addEventListener('click', async () => {
        if (
            await showConfirmDialog({
                title: 'Clear Cloud Data',
                message:
                    'Your Synced Library, Playlists, and Profile Are Deleted From the Server. This Cannot Be Undone.',
                confirmLabel: 'Clear Cloud Data',
                isDanger: true,
            })
        ) {
            try {
                await syncManager.clearCloudData();
                await showAlertDialog({ title: 'Cloud Data Cleared', message: 'All Cloud Data Has Been Deleted.' });
                await authManager.signOut();
            } catch (error) {
                console.error('Failed to clear cloud data:', error);
                showNotification(`Cloud Data Could Not Be Deleted. ${error.message}`, 'error');
            }
        }
    });

    // Backup & Restore
    document.getElementById('export-library-btn')?.addEventListener('click', async () => {
        const data = await db.exportData();
        downloadTextFile(
            JSON.stringify(data, null, 2),
            `monochrome-library-${new Date().toISOString().split('T')[0]}.json`,
            'application/json'
        );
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
                    title: 'Library Imported',
                    message: 'Your Library Has Been Imported. Reload the App to Apply All Updates.',
                    confirmLabel: 'Reload',
                });
                window.location.reload();
            } catch (err) {
                console.error('Import failed:', err);
                showNotification(
                    'The Library Could Not Be Imported. Choose a JSON File Exported From Monochrome.',
                    'error'
                );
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
        downloadTextFile(
            JSON.stringify(settingsToExport, null, 2),
            `monochrome-settings-${new Date().toISOString().split('T')[0]}.json`,
            'application/json'
        );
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
                    title: 'Settings Imported',
                    message: 'Settings Imported. Reload the App to Apply All Changes.',
                    confirmLabel: 'Reload',
                });
                window.location.reload();
            } catch (err) {
                console.error('Import failed:', err);
                showNotification(
                    'The Settings Could Not Be Imported. Choose a JSON File Exported From Monochrome.',
                    'error'
                );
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
        if (pbFromEnv && customPbUrlInput) customPbUrlInput.closest('.form-field').style.display = 'none';
        if (authFromEnv && customAppwriteEndpointInput)
            customAppwriteEndpointInput.closest('.form-field').style.display = 'none';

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
                title: 'Settings Saved',
                message: 'Custom Database Settings Saved. Reload to Apply.',
                confirmLabel: 'Reload',
            });
            window.location.reload();
        });

        customDbResetBtn.addEventListener('click', async () => {
            if (
                await showConfirmDialog({
                    title: 'Reset Custom Database',
                    message: 'Reset Custom Database Settings to Default?',
                    confirmLabel: 'Reset',
                    isDanger: true,
                })
            ) {
                localStorage.removeItem('monochrome-pocketbase-url');
                localStorage.removeItem('monochrome-auth-url');
                localStorage.removeItem('monochrome-appwrite-endpoint');
                localStorage.removeItem('monochrome-appwrite-project');
                await showAlertDialog({
                    title: 'Settings Reset',
                    message: 'Custom Database Settings Cleared. Reload to Apply.',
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
                    title: 'Reset Local Data',
                    message:
                        'This Will Clear All Local Data Including Settings, Cache, and Library. Cloud-Synced Data Will Not Be Affected.',
                    confirmLabel: 'Reset Local Data',
                    isDanger: true,
                })
            ) {
                try {
                    localStorage.setItem('monochrome-reset-pending', '1');
                    window.location.reload();
                } catch (error) {
                    console.error('Failed to reset local data:', error);
                    showNotification(`Local Data Could Not Be Reset. ${error.message}`, 'error');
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

        // Update manage button text while preserving its settings icon
        setButtonLabel(manageBtn, totalCount > 0 ? `Manage (${totalCount})` : 'Manage');

        // Show/hide clear all button using default CSS flex layout
        if (clearAllBtn) {
            clearAllBtn.style.display = totalCount > 0 ? '' : 'none';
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
                    <button type="button" class="btn-secondary unblock-btn" data-id="${artist.id}" data-type="artist">Unblock</button>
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
                    <button type="button" class="btn-secondary unblock-btn" data-id="${album.id}" data-type="album">Unblock</button>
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
                    <button type="button" class="btn-secondary unblock-btn" data-id="${track.id}" data-type="track">Unblock</button>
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
                    title: 'Unblock All Content',
                    message: 'Every Blocked Artist, Album, and Track Can Appear in Recommendations Again.',
                    confirmLabel: 'Unblock All',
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

    const sourceLockSelect = document.getElementById('source-lock-setting');
    if (sourceLockSelect) {
        sourceLockSelect.value = sourceLockSettings.get();
        sourceLockSelect.addEventListener('change', (e) => {
            sourceLockSettings.set(e.target.value);
        });
    }
}
