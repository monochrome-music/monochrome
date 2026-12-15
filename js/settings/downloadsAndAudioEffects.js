// js/settings/downloadsAndAudioEffects.js
import {
    replayGainSettings,
    downloadQualitySettings,
    losslessContainerSettings,
    coverArtSizeSettings,
    qualityBadgeSettings,
    trackDateSettings,
    playlistSettings,
    monoAudioSettings,
    exponentialVolumeSettings,
    audioEffectsSettings,
    binauralDspSettings,
} from '../storage.js';
import { audioContextManager } from '../audio-context.js';
import { connectSettings, defaultDeviceName, deviceConnect } from '../device-connect.js';
import { db } from '../db.js';
import { containerFormats, customFormats } from '../ffmpegFormats.ts';
import { BulkDownloadMethod, modernSettings } from '../ModernSettings.js';

export async function initializeDownloadsAndAudioEffectsSettings({ player }) {
    const connectToggle = document.getElementById('connect-toggle');
    if (connectToggle) {
        connectToggle.checked = connectSettings.isEnabled();
        connectToggle.addEventListener('change', (e) => deviceConnect.setEnabled(e.target.checked));
    }

    const connectName = document.getElementById('connect-device-name');
    if (connectName) {
        connectName.placeholder = defaultDeviceName();
        connectName.value = localStorage.getItem('connect-device-name') || '';
        connectName.addEventListener('change', (e) => deviceConnect.rename(e.target.value));
    }

    // Streaming Quality setting
    const streamingQualitySetting = document.getElementById('streaming-quality-setting');
    if (streamingQualitySetting) {
        localStorage.removeItem('adaptive-playback-quality');
        streamingQualitySetting.value = player.quality;
        if (streamingQualitySetting.value !== player.quality) streamingQualitySetting.value = 'LOSSLESS';

        streamingQualitySetting.addEventListener('change', (e) => {
            player.setQuality(e.target.value);
            localStorage.setItem('playback-quality', e.target.value);
        });
    }

    // Download Quality setting
    const downloadQualitySetting = document.getElementById('download-quality-setting');
    if (downloadQualitySetting) {
        // Assign categories to the static (native) options already in the HTML
        const staticCategories = {
            LOSSLESS: 'Lossless',
            HIGH: 'AAC',
            LOW: 'AAC',
        };

        // Collect static options first (preserving their original order)
        const allOptions = Array.from(downloadQualitySetting.options).map((opt, index) => ({
            value: opt.value,
            text: opt.textContent.trim(),
            category: staticCategories[opt.value] || 'Other',
            sources: opt.dataset.sources || '',
            order: index,
        }));

        // Append custom (ffmpeg-transcoded) format options
        for (const [key, fmt] of Object.entries(customFormats)) {
            allOptions.push({
                value: key,
                text: fmt.displayName,
                category: fmt.category,
                sources: '',
                order: allOptions.length,
            });
        }

        // Sort by category order first, then by bitrate descending within each category
        // so higher-quality options always appear before lower-quality ones.
        // Options without an explicit kbps value (lossless) use Infinity so they
        // sort to the top; ties preserve the authored option order.
        const getBitrate = (text) => {
            const m = text.match(/(\d+)\s*kbps/i);
            return m ? parseInt(m[1], 10) : Infinity;
        };
        const categoryOrder = ['Lossless', 'AAC', 'MP3', 'OGG', 'Opus'];
        allOptions.sort((a, b) => {
            if (a.category === b.category && a.category === 'Lossless') return 0;
            const ai = categoryOrder.indexOf(a.category);
            const bi = categoryOrder.indexOf(b.category);
            const categoryDiff = (ai === -1 ? categoryOrder.length : ai) - (bi === -1 ? categoryOrder.length : bi);
            if (categoryDiff !== 0) return categoryDiff;
            const bitrateA = getBitrate(a.text);
            const bitrateB = getBitrate(b.text);
            if (bitrateA !== bitrateB) return bitrateB - bitrateA;
            return a.order - b.order;
        });

        // Rebuild the select with optgroup elements per category
        downloadQualitySetting.innerHTML = '';
        let currentGroup = null;
        let currentCategory = null;
        for (const opt of allOptions) {
            if (opt.category !== currentCategory) {
                currentCategory = opt.category;
                currentGroup = document.createElement('optgroup');
                currentGroup.label = opt.category;
                downloadQualitySetting.appendChild(currentGroup);
            }
            const option = document.createElement('option');
            option.value = opt.value;
            option.textContent = opt.text;
            if (opt.sources) option.dataset.sources = opt.sources;
            currentGroup.appendChild(option);
        }

        downloadQualitySetting.value = downloadQualitySettings.getQuality();

        const sourcesDescription = document.getElementById('download-quality-sources');
        const updateDownloadQualityDetails = () => {
            const sources = downloadQualitySetting.selectedOptions?.[0]?.dataset.sources;
            if (sourcesDescription) {
                sourcesDescription.textContent = sources
                    ? `Supported Sources: ${sources}`
                    : 'Quality for Track Downloads';
            }
        };
        updateDownloadQualityDetails();

        downloadQualitySetting.addEventListener('change', (e) => {
            downloadQualitySettings.setQuality(e.target.value);
            updateLosslessContainerVisibility();
            updateDownloadQualityDetails();
        });
    }

    const losslessContainerSetting = document.getElementById('lossless-container-setting');
    const losslessContainerSettingItem = losslessContainerSetting?.closest('.setting-item');

    /** Shows/hides the Lossless Container setting based on the selected quality */
    function updateLosslessContainerVisibility() {
        if (!losslessContainerSettingItem) return;
        const quality = downloadQualitySettings.getQuality();
        const isLossless = quality === 'LOSSLESS';
        losslessContainerSettingItem.style.display = isLossless ? '' : 'none';
    }

    if (losslessContainerSetting) {
        const noChangeOption = losslessContainerSetting.querySelector('option:last-child');
        noChangeOption.remove();

        for (const [internalName, { displayName }] of Object.entries(containerFormats)) {
            const option = document.createElement('option');
            option.value = internalName;
            option.textContent = displayName;
            losslessContainerSetting.appendChild(option);
        }

        losslessContainerSetting.append(noChangeOption);

        losslessContainerSetting.value = losslessContainerSettings.getContainer();

        losslessContainerSetting.addEventListener('change', (e) => {
            losslessContainerSettings.setContainer(e.target.value);
        });
    }

    updateLosslessContainerVisibility();

    // Cover Art Size setting
    const coverArtSizeSetting = document.getElementById('cover-art-size-setting');
    if (coverArtSizeSetting) {
        coverArtSizeSetting.value = coverArtSizeSettings.getSize();

        coverArtSizeSetting.addEventListener('change', (e) => {
            coverArtSizeSettings.setSize(e.target.value);
        });
    }

    // Quality Badge Settings
    const showQualityBadgesToggle = document.getElementById('show-quality-badges-toggle');
    if (showQualityBadgesToggle) {
        showQualityBadgesToggle.checked = qualityBadgeSettings.isEnabled();
        showQualityBadgesToggle.addEventListener('change', async (e) => {
            qualityBadgeSettings.setEnabled(e.target.checked);
            // Re-render queue if available, but don't force navigation to library
            if (window.renderQueueFunction) await window.renderQueueFunction();
        });
    }

    // Track Date Settings
    const useAlbumReleaseYearToggle = document.getElementById('use-album-release-year-toggle');
    if (useAlbumReleaseYearToggle) {
        useAlbumReleaseYearToggle.checked = trackDateSettings.useAlbumYear();
        useAlbumReleaseYearToggle.addEventListener('change', (e) => {
            trackDateSettings.setUseAlbumYear(e.target.checked);
        });
    }

    const forceZipBlobToggle = document.getElementById('force-zip-blob-toggle');
    const forceZipBlobSettingItem = forceZipBlobToggle?.closest('.setting-item');
    const hasFileSystemAccess =
        'showSaveFilePicker' in window &&
        typeof FileSystemFileHandle !== 'undefined' &&
        'createWritable' in FileSystemFileHandle.prototype;
    const hasFolderPicker = 'showDirectoryPicker' in window;

    const rememberFolderSetting = document.getElementById('remember-folder-setting');
    const rememberFolderToggle = document.getElementById('remember-folder-toggle');
    const resetSavedFolderSetting = document.getElementById('reset-saved-folder-setting');
    const resetSavedFolderBtn = document.getElementById('reset-saved-folder-btn');
    const singleToFolderSetting = document.getElementById('single-to-folder-setting');
    const singleToFolderToggle = document.getElementById('single-to-folder-toggle');

    /** Shows/hides the Force ZIP as Blob setting based on method and browser support */
    function updateForceZipBlobVisibility() {
        if (!forceZipBlobSettingItem) return;
        const method = modernSettings.bulkDownloadMethod;
        // Only relevant when zip method is selected and the browser supports streaming
        const visible = method === BulkDownloadMethod.Zip && hasFileSystemAccess;
        forceZipBlobSettingItem.style.display = visible ? '' : 'none';
    }

    /** Shows/hides folder-picker-specific and folder-method settings */
    async function updateFolderMethodVisibility() {
        const method = modernSettings.bulkDownloadMethod;
        const isFolderMethod = method === BulkDownloadMethod.Folder;
        const isFolderOrLocal = isFolderMethod || method === BulkDownloadMethod.LocalMedia;

        if (rememberFolderSetting) {
            rememberFolderSetting.style.display = isFolderMethod && hasFolderPicker ? '' : 'none';
        }

        // Reset button: only visible when folder method + remember enabled + valid saved handle exists
        if (resetSavedFolderSetting) {
            let showReset = false;
            if (isFolderMethod && hasFolderPicker && modernSettings.rememberBulkDownloadFolder) {
                const savedHandle = modernSettings.bulkDownloadFolder;
                showReset = !!savedHandle;
            }
            resetSavedFolderSetting.style.display = showReset ? '' : 'none';
        }

        if (singleToFolderSetting) {
            singleToFolderSetting.style.display = isFolderOrLocal ? '' : 'none';
        }
    }

    const bulkDownloadMethod = document.getElementById('bulk-download-method');
    if (bulkDownloadMethod) {
        // Remove the folder picker option if the browser doesn't support it
        if (!hasFolderPicker) {
            const folderOption = bulkDownloadMethod.querySelector('option[value="folder"]');
            if (folderOption) {
                folderOption.remove();
            }
            const localOption = bulkDownloadMethod.querySelector('option[value="local"]');
            if (localOption) {
                localOption.remove();
            }
            // If the stored method is 'folder' or 'local' without native support, fall back to 'zip'
            const currentMethod = modernSettings.bulkDownloadMethod;
            if (currentMethod === BulkDownloadMethod.Folder || currentMethod === BulkDownloadMethod.LocalMedia) {
                modernSettings.bulkDownloadMethod = BulkDownloadMethod.Zip;
            }
        }
        bulkDownloadMethod.value = modernSettings.bulkDownloadMethod;
        bulkDownloadMethod.addEventListener('change', async (e) => {
            const previousMethod = modernSettings.bulkDownloadMethod;
            const newMethod = e.target.value;
            modernSettings.bulkDownloadMethod = newMethod;

            // When switching to 'local', prompt to select the local media folder if not yet configured
            if (newMethod === BulkDownloadMethod.LocalMedia) {
                const existingHandle = await db.getSetting('local_folder_handle');
                if (!existingHandle) {
                    let picked = false;
                    try {
                        if (hasFolderPicker) {
                            const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
                            if (handle) {
                                picked = true;
                                await db.saveSetting('local_folder_handle', handle);
                            }
                        }
                    } catch {
                        // User cancelled the picker
                    }

                    if (!picked) {
                        // Revert to the previous method since no folder was selected.
                        // Guard against the edge case where the previousMethod option
                        // no longer exists in the dropdown (e.g. removed due to no API support).
                        if (bulkDownloadMethod.querySelector(`option[value="${previousMethod}"]`)) {
                            modernSettings.bulkDownloadMethod = previousMethod;
                            bulkDownloadMethod.value = previousMethod;
                        } else {
                            // Fall back to zip which is always present
                            modernSettings.bulkDownloadMethod = 'zip';
                            bulkDownloadMethod.value = 'zip';
                        }
                    }
                }
            }
            await modernSettings.waitPending();

            updateForceZipBlobVisibility();
            await updateFolderMethodVisibility();
        });
    }

    if (rememberFolderToggle) {
        rememberFolderToggle.checked = modernSettings.rememberBulkDownloadFolder;
        rememberFolderToggle.addEventListener('change', async (e) => {
            modernSettings.rememberBulkDownloadFolder = !!e.target.checked;
            await modernSettings.waitPending();
            await updateFolderMethodVisibility();
        });
    }

    if (resetSavedFolderBtn) {
        resetSavedFolderBtn.addEventListener('click', async () => {
            modernSettings.bulkDownloadFolder = null;
            await modernSettings.waitPending();
            await updateFolderMethodVisibility();
        });
    }

    if (singleToFolderToggle) {
        singleToFolderToggle.checked = modernSettings.downloadSinglesToFolder;
        singleToFolderToggle.addEventListener('change', (e) => {
            modernSettings.downloadSinglesToFolder = !!e.target.checked;
        });
    }

    if (forceZipBlobToggle) {
        forceZipBlobToggle.checked = modernSettings.forceZipBlob;
        forceZipBlobToggle.addEventListener('change', (e) => {
            modernSettings.forceZipBlob = !!e.target.checked;
        });
    }

    updateForceZipBlobVisibility();
    await updateFolderMethodVisibility();

    const includeCoverToggle = document.getElementById('include-cover-toggle');
    if (includeCoverToggle) {
        includeCoverToggle.checked = playlistSettings.shouldIncludeCover();
        includeCoverToggle.addEventListener('change', (e) => {
            playlistSettings.setIncludeCover(e.target.checked);
        });
    }

    // ReplayGain Settings
    const replayGainMode = document.getElementById('replay-gain-mode');
    if (replayGainMode) {
        replayGainMode.value = replayGainSettings.getMode();
        replayGainMode.addEventListener('change', (e) => {
            replayGainSettings.setMode(e.target.value);
            player.applyReplayGain();
        });
    }

    const replayGainPreamp = document.getElementById('replay-gain-preamp');
    if (replayGainPreamp) {
        replayGainPreamp.value = replayGainSettings.getPreamp();
        replayGainPreamp.addEventListener('change', (e) => {
            const val = parseFloat(e.target.value);
            replayGainSettings.setPreamp(isNaN(val) ? 3 : val);
            player.applyReplayGain();
        });
    }

    // Mono Audio Toggle
    const monoAudioToggle = document.getElementById('mono-audio-toggle');
    if (monoAudioToggle) {
        monoAudioToggle.checked = monoAudioSettings.isEnabled();
        monoAudioToggle.addEventListener('change', (e) => {
            const enabled = e.target.checked;
            monoAudioSettings.setEnabled(enabled);
            audioContextManager.toggleMonoAudio(enabled);
        });
    }

    // ========================================
    // Binaural / Spatial DSP
    // ========================================
    const binauralToggle = document.getElementById('binaural-dsp-toggle');
    const binauralContainer = document.getElementById('binaural-dsp-container');
    const binauralCrossfeedToggle = document.getElementById('binaural-crossfeed-toggle');
    const binauralCrossfeedLevel = document.getElementById('binaural-crossfeed-level');
    const crossfeedLevelRow = document.getElementById('crossfeed-level-row');
    const binauralHrtfPreset = document.getElementById('binaural-hrtf-preset');
    const binauralWideningToggle = document.getElementById('binaural-widening-toggle');
    const binauralWideningSlider = document.getElementById('binaural-widening-slider');
    const binauralWidthValue = document.getElementById('binaural-width-value');
    const wideningSliderRow = document.getElementById('widening-slider-row');

    if (binauralToggle && binauralContainer) {
        const isEnabled = binauralDspSettings.isEnabled();
        binauralToggle.checked = isEnabled;
        binauralContainer.style.display = isEnabled ? 'block' : 'none';

        binauralToggle.addEventListener('change', async (e) => {
            const enabled = e.target.checked;
            binauralContainer.style.display = enabled ? 'block' : 'none';
            await audioContextManager.toggleBinaural(enabled);
        });
    }

    if (binauralCrossfeedToggle) {
        binauralCrossfeedToggle.checked = binauralDspSettings.getCrossfeedEnabled();
        if (crossfeedLevelRow) {
            crossfeedLevelRow.style.display = binauralCrossfeedToggle.checked ? 'flex' : 'none';
        }
        binauralCrossfeedToggle.addEventListener('change', async (e) => {
            const enabled = e.target.checked;
            if (crossfeedLevelRow) {
                crossfeedLevelRow.style.display = enabled ? 'flex' : 'none';
            }
            await audioContextManager.setBinauralCrossfeedEnabled(enabled);
        });
    }

    if (binauralCrossfeedLevel) {
        binauralCrossfeedLevel.value = binauralDspSettings.getCrossfeedLevel();
        binauralCrossfeedLevel.addEventListener('change', (e) => {
            audioContextManager.setBinauralCrossfeedLevel(e.target.value);
        });
    }

    if (binauralHrtfPreset) {
        binauralHrtfPreset.value = binauralDspSettings.getHrtfPreset();
        binauralHrtfPreset.addEventListener('change', async (e) => {
            await audioContextManager.setBinauralHrtfPreset(e.target.value);
        });
    }

    if (binauralWideningToggle) {
        binauralWideningToggle.checked = binauralDspSettings.getWideningEnabled();
        if (wideningSliderRow) {
            wideningSliderRow.style.display = binauralWideningToggle.checked ? 'flex' : 'none';
        }
        binauralWideningToggle.addEventListener('change', async (e) => {
            const enabled = e.target.checked;
            if (wideningSliderRow) {
                wideningSliderRow.style.display = enabled ? 'flex' : 'none';
            }
            await audioContextManager.setBinauralWideningEnabled(enabled);
        });
    }

    if (binauralWideningSlider && binauralWidthValue) {
        binauralWideningSlider.value = binauralDspSettings.getWideningAmount();
        binauralWidthValue.textContent = parseFloat(binauralWideningSlider.value).toFixed(2);
        binauralWideningSlider.addEventListener('input', (e) => {
            const amount = parseFloat(e.target.value);
            binauralWidthValue.textContent = amount.toFixed(2);
            audioContextManager.setBinauralWidening(amount);
        });
    }

    // Listen for binaural mode changes (multichannel detection)
    window.addEventListener('binaural-mode-changed', (e) => {
        const statusEl = document.getElementById('binaural-status');
        if (statusEl) {
            const { mode, channels } = e.detail;
            const label = statusEl.querySelector('.binaural-mode-label');
            if (label) {
                label.textContent =
                    mode === 'multichannel'
                        ? `Mode: Multichannel (${channels > 6 ? '7.1' : '5.1'} → Binaural)`
                        : 'Mode: Stereo';
            }
        }
    });

    // Exponential Volume Toggle
    const exponentialVolumeToggle = document.getElementById('exponential-volume-toggle');
    if (exponentialVolumeToggle) {
        exponentialVolumeToggle.checked = exponentialVolumeSettings.isEnabled();
        exponentialVolumeToggle.addEventListener('change', (e) => {
            exponentialVolumeSettings.setEnabled(e.target.checked);
            // Re-apply current volume to use new curve
            player.applyReplayGain();
        });
    }

    // ========================================
    // Audio Effects (Playback Speed)
    // ========================================
    const playbackSpeedSlider = document.getElementById('playback-speed-slider');
    const playbackSpeedInput = document.getElementById('playback-speed-input');
    const playbackSpeedReset = document.getElementById('playback-speed-reset');

    if (playbackSpeedSlider && playbackSpeedInput) {
        // Helper function to update both controls
        const updatePlaybackSpeedControls = (speed) => {
            const parsedSpeed = parseFloat(speed);
            const validSpeed = Math.max(0.01, Math.min(100, isNaN(parsedSpeed) ? 1.0 : parsedSpeed));
            playbackSpeedInput.value = validSpeed;
            // Only update slider if value is within slider range
            if (validSpeed >= 0.25 && validSpeed <= 4.0) {
                playbackSpeedSlider.value = validSpeed;
            }
            return validSpeed;
        };

        // Initialize with current value
        const currentSpeed = audioEffectsSettings.getSpeed();
        updatePlaybackSpeedControls(currentSpeed);

        playbackSpeedSlider.addEventListener('input', (e) => {
            const speed = parseFloat(e.target.value);
            playbackSpeedInput.value = speed;
            audioEffectsSettings.setSpeed(speed);
            player.setPlaybackSpeed(speed);
        });

        playbackSpeedInput.addEventListener('input', (e) => {
            const speed = parseFloat(e.target.value);
            if (!isNaN(speed) && speed >= 0.01 && speed <= 100) {
                if (speed >= 0.25 && speed <= 4.0) {
                    playbackSpeedSlider.value = speed;
                }
                audioEffectsSettings.setSpeed(speed);
                player.setPlaybackSpeed(speed);
            }
        });

        playbackSpeedInput.addEventListener('change', (e) => {
            const speed = parseFloat(e.target.value);
            const validSpeed = updatePlaybackSpeedControls(speed);
            audioEffectsSettings.setSpeed(validSpeed);
            player.setPlaybackSpeed(validSpeed);
        });

        if (playbackSpeedReset) {
            playbackSpeedReset.addEventListener('click', () => {
                const defaultSpeed = audioEffectsSettings.resetSpeed();
                updatePlaybackSpeedControls(defaultSpeed);
                player.setPlaybackSpeed(defaultSpeed);
            });
        }
    }

    // ========================================
    // Preserve Pitch Toggle
    // ========================================
    const preservePitchToggle = document.getElementById('preserve-pitch-toggle');
    if (preservePitchToggle) {
        preservePitchToggle.checked = audioEffectsSettings.isPreservePitchEnabled();

        preservePitchToggle.addEventListener('change', (e) => {
            player.setPreservePitch(e.target.checked);
        });
    }

    // Watch for downloads tab becoming active and update setting visibility
    const downloadsTabContent = document.getElementById('settings-tab-downloads');
    if (downloadsTabContent) {
        const observer = new MutationObserver(async (mutations) => {
            for (const mutation of mutations) {
                if (mutation.type === 'attributes' && mutation.attributeName === 'class') {
                    if (downloadsTabContent.classList.contains('active')) {
                        console.log('[Settings] Downloads tab became active, updating setting visibility');
                        updateForceZipBlobVisibility();
                        await updateFolderMethodVisibility();
                    }
                }
            }
        });
        observer.observe(downloadsTabContent, { attributes: true });
    }
}
