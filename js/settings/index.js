// js/settings/index.js
import { settingsUiState } from '../storage.js';
import { initializeAccountAndScrobblingSettings } from './accountAndScrobbling.js';
import { initializeDownloadsAndAudioEffectsSettings } from './downloadsAndAudioEffects.js';
import { initializeGraphicEqualizerSettings } from './graphicEqualizer.js';
import { initializePrecisionEqualizerSettings } from './equalizer.js';
import { initializeAppearanceAndLayoutSettings } from './appearanceAndLayout.js';
import { initializeInstancesAndDataSettings } from './instancesAndData.js';

export async function initializeSettings(scrobbler, player, api, ui) {
    const savedTab = settingsUiState.getActiveTab();
    const settingsTab = document.querySelector(`.settings-tab[data-tab="${savedTab}"]`);
    if (settingsTab) {
        document.querySelectorAll('.settings-tab').forEach((t) => t.classList.remove('active'));
        document.querySelectorAll('.settings-tab-content').forEach((c) => c.classList.remove('active'));
        settingsTab.classList.add('active');
        document.getElementById(`settings-tab-${savedTab}`)?.classList.add('active');
    }

    initializeAccountAndScrobblingSettings({ scrobbler });
    await initializeDownloadsAndAudioEffectsSettings({ player });
    initializeGraphicEqualizerSettings();
    await initializePrecisionEqualizerSettings();
    await initializeAppearanceAndLayoutSettings({ player, ui });
    await initializeInstancesAndDataSettings({ api, ui });
}
