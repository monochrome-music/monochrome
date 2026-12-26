import { equalizerSettings } from '../../storage.js';
import { audioContextManager } from '../../audio-context.js';
import { POPULAR_HEADPHONES } from '../../autoeq-importer.js';

/** Band buttons, the on switch, and the state restored on startup. */
export async function restoreEqualizer(eq) {
    const addBandBtn = document.getElementById('autoeq-add-band-btn');
    const removeBandBtn = document.getElementById('autoeq-remove-band-btn');
    const resetBandsBtn = document.getElementById('autoeq-reset-bands-btn');

    if (addBandBtn) {
        addBandBtn.addEventListener('click', () => {
            let bands = eq.getActiveBands();
            if (!bands) {
                bands = [];
                eq.setActiveBands(bands);
            }
            if (bands.length >= 32) return;
            bands.push({
                id: bands.length,
                type: 'peaking',
                freq: 1000,
                gain: 0,
                q: 1.0,
                enabled: true,
                channel: 'stereo',
            });
            eq.applyBandsToAudio(bands);
            eq.renderBandControls(bands);
            eq.computeCorrectedCurve();
            eq.drawAutoEQGraph();
        });
    }

    if (removeBandBtn) {
        removeBandBtn.addEventListener('click', () => {
            const bands = eq.getActiveBands();
            if (!bands || bands.length <= 1) return;
            bands.pop();
            eq.applyBandsToAudio(bands);
            eq.renderBandControls(bands);
            eq.computeCorrectedCurve();
            eq.drawAutoEQGraph();
        });
    }

    if (resetBandsBtn) {
        resetBandsBtn.addEventListener('click', () => {
            const bands = eq.getActiveBands();
            if (!bands) return;
            bands.forEach((b) => {
                b.gain = 0;
            });
            eq.applyBandsToAudio(bands);
            eq.renderBandControls(bands);
            eq.computeCorrectedCurve();
            eq.drawAutoEQGraph();
        });
    }

    // EQ Toggle (enable/disable)
    if (eq.eqToggle) {
        eq.eqToggle.checked = equalizerSettings.isEnabled();
        eq.updateEQContainerVisibility(eq.eqToggle.checked);

        eq.eqToggle.addEventListener('change', (e) => {
            const enabled = e.target.checked;
            equalizerSettings.setEnabled(enabled);
            eq.updateEQContainerVisibility(enabled);

            if (eq.currentMode === 'legacy') {
                // Legacy mode uses graphic EQ chain
                audioContextManager.isEQEnabled = false;
                audioContextManager.toggleGraphicEQ(enabled);
            } else {
                // AutoEQ/Parametric/Speaker modes use parametric EQ chain
                audioContextManager.toggleEQ(enabled);
                audioContextManager.toggleGraphicEQ(false);
            }
        });
    }

    // Initial render of saved profiles
    eq.renderSavedProfiles();

    // Hide parametric-only elements on startup (default mode is autoeq)
    const initPresetRow = document.getElementById('autoeq-preset-row');
    const initParaProfiles = document.getElementById('autoeq-parametric-profiles');
    if (initPresetRow) initPresetRow.style.display = 'none';
    if (initParaProfiles) initParaProfiles.style.display = 'none';

    // Auto-load headphone database
    await eq.loadFullDatabase();

    // Auto-load default popular headphone if no saved profile is active
    const activeProfileId = equalizerSettings.getActiveAutoEQProfile();
    if (!activeProfileId) {
        // Try restoring last selected headphone (persisted measurement + entry)
        const lastHp = equalizerSettings.getLastHeadphone();
        if (lastHp) {
            eq.autoeqSelectedMeasurement = lastHp.measurementData;
            eq.autoeqSelectedEntry = lastHp.entry;
            if (eq.autoeqHeadphoneSelect) {
                let opt = eq.autoeqHeadphoneSelect.querySelector(`option[value="${lastHp.entry.name}"]`);
                if (!opt) {
                    opt = document.createElement('option');
                    opt.value = lastHp.entry.name;
                    opt.textContent = lastHp.entry.name.replace(/\s*\([^)]*\)\s*$/, '');
                    eq.autoeqHeadphoneSelect.appendChild(opt);
                }
                eq.autoeqHeadphoneSelect.value = lastHp.entry.name;
            }
            if (eq.autoeqRunBtn) eq.autoeqRunBtn.disabled = false;
            requestAnimationFrame(eq.drawAutoEQGraph);
        } else if (POPULAR_HEADPHONES.length > 0) {
            await eq.loadHeadphoneEntry(POPULAR_HEADPHONES[0]);
        }
    }

    // Initial draw of graph (if EQ is enabled)
    if (equalizerSettings.isEnabled()) {
        requestAnimationFrame(eq.drawAutoEQGraph);
    }

    // Load active profile on startup
    if (activeProfileId) {
        const profiles = equalizerSettings.getAutoEQProfiles();
        if (profiles[activeProfileId]) {
            eq.restoreAutoEQProfile(profiles[activeProfileId]);
            if (eq.autoeqRunBtn) eq.autoeqRunBtn.disabled = false;
            if (eq.autoeqCurrentBands) eq.renderBandControls(eq.autoeqCurrentBands);
            requestAnimationFrame(eq.drawAutoEQGraph);
        }
    }

    // Restore parametric EQ active profile on startup
    const activeParametricId = localStorage.getItem(eq.PARAMETRIC_ACTIVE_KEY);
    if (activeParametricId) {
        const parametricProfiles = eq.getParametricProfiles();
        const paraProfile = parametricProfiles[activeParametricId];
        if (paraProfile && paraProfile.bands) {
            eq.parametricBands = paraProfile.bands.map((b) => ({ ...b }));
        }
    }

    // Restore speaker EQ active profile on startup
    const activeSpeakerId = localStorage.getItem(eq.SPEAKER_ACTIVE_PROFILE_KEY);
    if (activeSpeakerId) {
        const speakerProfiles = eq.getSpeakerProfiles();
        const spkProfile = speakerProfiles[activeSpeakerId];
        if (spkProfile) eq.restoreSpeakerProfile(spkProfile);
    }

    // Restore EQ mode on startup
    const savedEQMode = localStorage.getItem(eq.EQ_MODE_KEY);
    if (savedEQMode && ['autoeq', 'parametric', 'speaker', 'legacy'].includes(savedEQMode)) {
        eq.setEQMode(savedEQMode);
    }
}
