import { downloadTextFile } from '../../fileDownload.ts';
import { getPresetsForBandCount } from '../../equalizerPresets.js';
import { equalizerSettings } from '../../storage.js';

/** Parametric presets, profiles, import, and export. */
export function setupParametric(eq) {
    // Mid/Side presets define complete band arrays with per-band channel modes
    const MS_PRESETS = {
        shelf_warm: {
            name: 'Warm',
            bands: [
                { id: 0, type: 'lowshelf', freq: 200, gain: 3.0, q: 0.7, enabled: true, channel: 'stereo' },
                { id: 1, type: 'highshelf', freq: 6000, gain: -2.0, q: 0.6, enabled: true, channel: 'stereo' },
                { id: 2, type: 'peaking', freq: 3000, gain: -1.0, q: 1.2, enabled: true, channel: 'stereo' },
                { id: 3, type: 'peaking', freq: 800, gain: 0.5, q: 0.8, enabled: true, channel: 'stereo' },
            ],
        },
        shelf_bright: {
            name: 'Bright & Airy',
            bands: [
                { id: 0, type: 'highshelf', freq: 8000, gain: 3.0, q: 0.5, enabled: true, channel: 'stereo' },
                { id: 1, type: 'lowshelf', freq: 150, gain: -1.5, q: 0.6, enabled: true, channel: 'stereo' },
                { id: 2, type: 'peaking', freq: 5000, gain: 1.0, q: 1.5, enabled: true, channel: 'stereo' },
                { id: 3, type: 'peaking', freq: 2500, gain: 0.5, q: 1.0, enabled: true, channel: 'stereo' },
            ],
        },
        shelf_hifi: {
            name: 'Hi-Fi',
            bands: [
                { id: 0, type: 'lowshelf', freq: 80, gain: 2.5, q: 0.7, enabled: true, channel: 'stereo' },
                { id: 1, type: 'highshelf', freq: 10000, gain: 2.0, q: 0.5, enabled: true, channel: 'stereo' },
                { id: 2, type: 'peaking', freq: 400, gain: -1.0, q: 1.0, enabled: true, channel: 'stereo' },
                { id: 3, type: 'peaking', freq: 3000, gain: 0.5, q: 1.5, enabled: true, channel: 'stereo' },
            ],
        },
        shelf_dark: {
            name: 'Dark & Smooth',
            bands: [
                { id: 0, type: 'highshelf', freq: 5000, gain: -3.0, q: 0.5, enabled: true, channel: 'stereo' },
                { id: 1, type: 'lowshelf', freq: 150, gain: 2.0, q: 0.7, enabled: true, channel: 'stereo' },
                { id: 2, type: 'peaking', freq: 2500, gain: -1.5, q: 1.2, enabled: true, channel: 'stereo' },
                { id: 3, type: 'peaking', freq: 600, gain: 0.5, q: 0.8, enabled: true, channel: 'stereo' },
            ],
        },
        shelf_radio: {
            name: 'Radio Ready',
            bands: [
                { id: 0, type: 'lowshelf', freq: 100, gain: 2.0, q: 0.7, enabled: true, channel: 'stereo' },
                { id: 1, type: 'peaking', freq: 3000, gain: 2.0, q: 1.8, enabled: true, channel: 'stereo' },
                { id: 2, type: 'highshelf', freq: 10000, gain: 1.5, q: 0.5, enabled: true, channel: 'stereo' },
                { id: 3, type: 'peaking', freq: 500, gain: -1.5, q: 1.0, enabled: true, channel: 'stereo' },
                { id: 4, type: 'peaking', freq: 7000, gain: -0.5, q: 2.0, enabled: true, channel: 'stereo' },
            ],
        },
        ms_vocal_clarity: {
            name: 'M/S Vocal Clarity',
            bands: [
                { id: 0, type: 'lowshelf', freq: 100, gain: -3.5, q: 0.6, enabled: true, channel: 'side' },
                { id: 1, type: 'peaking', freq: 3500, gain: 2.0, q: 2.0, enabled: true, channel: 'mid' },
                { id: 2, type: 'peaking', freq: 350, gain: -1.5, q: 1.2, enabled: true, channel: 'mid' },
                { id: 3, type: 'peaking', freq: 3000, gain: -1.5, q: 1.5, enabled: true, channel: 'side' },
                { id: 4, type: 'highshelf', freq: 12000, gain: 1.5, q: 0.5, enabled: true, channel: 'side' },
                { id: 5, type: 'peaking', freq: 5000, gain: 1.0, q: 2.0, enabled: true, channel: 'mid' },
            ],
        },
        ms_wide_stereo: {
            name: 'M/S Wide Stereo',
            bands: [
                { id: 0, type: 'lowshelf', freq: 100, gain: -4.0, q: 0.6, enabled: true, channel: 'side' },
                { id: 1, type: 'peaking', freq: 1200, gain: 1.5, q: 1.0, enabled: true, channel: 'side' },
                { id: 2, type: 'highshelf', freq: 10000, gain: 2.0, q: 0.5, enabled: true, channel: 'side' },
                { id: 3, type: 'peaking', freq: 5000, gain: 1.0, q: 1.2, enabled: true, channel: 'side' },
                { id: 4, type: 'peaking', freq: 800, gain: -1.0, q: 1.0, enabled: true, channel: 'mid' },
                { id: 5, type: 'lowshelf', freq: 60, gain: 1.0, q: 0.7, enabled: true, channel: 'mid' },
            ],
        },
        ms_mono_bass: {
            name: 'M/S Mono Bass',
            bands: [
                { id: 0, type: 'lowshelf', freq: 120, gain: -5.0, q: 0.5, enabled: true, channel: 'side' },
                { id: 1, type: 'peaking', freq: 60, gain: 2.5, q: 0.7, enabled: true, channel: 'mid' },
                { id: 2, type: 'peaking', freq: 120, gain: 1.0, q: 1.2, enabled: true, channel: 'mid' },
                { id: 3, type: 'peaking', freq: 400, gain: 1.0, q: 0.8, enabled: true, channel: 'side' },
                { id: 4, type: 'highshelf', freq: 10000, gain: 1.0, q: 0.7, enabled: true, channel: 'stereo' },
            ],
        },
        ms_master_polish: {
            name: 'M/S Master Polish',
            bands: [
                { id: 0, type: 'lowshelf', freq: 100, gain: -3.5, q: 0.5, enabled: true, channel: 'side' },
                { id: 1, type: 'peaking', freq: 60, gain: 1.5, q: 0.7, enabled: true, channel: 'mid' },
                { id: 2, type: 'peaking', freq: 350, gain: -1.0, q: 1.2, enabled: true, channel: 'mid' },
                { id: 3, type: 'peaking', freq: 3000, gain: 1.5, q: 2.0, enabled: true, channel: 'mid' },
                { id: 4, type: 'peaking', freq: 3000, gain: -1.0, q: 1.5, enabled: true, channel: 'side' },
                { id: 5, type: 'highshelf', freq: 12000, gain: 2.0, q: 0.5, enabled: true, channel: 'side' },
                { id: 6, type: 'peaking', freq: 7000, gain: -0.5, q: 2.0, enabled: true, channel: 'stereo' },
                { id: 7, type: 'peaking', freq: 500, gain: -0.5, q: 0.8, enabled: true, channel: 'mid' },
            ],
        },
        ms_rock_master: {
            name: 'M/S Rock Master',
            bands: [
                { id: 0, type: 'lowshelf', freq: 100, gain: -4.0, q: 0.5, enabled: true, channel: 'side' },
                { id: 1, type: 'peaking', freq: 3500, gain: -2.5, q: 2.0, enabled: true, channel: 'side' },
                { id: 2, type: 'peaking', freq: 2500, gain: 1.5, q: 1.8, enabled: true, channel: 'mid' },
                { id: 3, type: 'peaking', freq: 60, gain: 1.5, q: 0.7, enabled: true, channel: 'mid' },
                { id: 4, type: 'highshelf', freq: 10000, gain: 1.5, q: 0.5, enabled: true, channel: 'side' },
                { id: 5, type: 'peaking', freq: 400, gain: -1.0, q: 1.0, enabled: true, channel: 'mid' },
                { id: 6, type: 'peaking', freq: 800, gain: 1.0, q: 1.0, enabled: true, channel: 'side' },
            ],
        },
        ms_hiphop: {
            name: 'M/S Hip-Hop',
            bands: [
                { id: 0, type: 'lowshelf', freq: 60, gain: 2.5, q: 0.5, enabled: true, channel: 'mid' },
                { id: 1, type: 'lowshelf', freq: 100, gain: -4.5, q: 0.5, enabled: true, channel: 'side' },
                { id: 2, type: 'peaking', freq: 3500, gain: 1.5, q: 2.0, enabled: true, channel: 'mid' },
                { id: 3, type: 'peaking', freq: 7000, gain: 1.5, q: 1.0, enabled: true, channel: 'side' },
                { id: 4, type: 'highshelf', freq: 12000, gain: 1.5, q: 0.5, enabled: true, channel: 'side' },
                { id: 5, type: 'peaking', freq: 300, gain: -1.0, q: 1.0, enabled: true, channel: 'mid' },
                { id: 6, type: 'peaking', freq: 500, gain: -0.5, q: 0.8, enabled: true, channel: 'mid' },
            ],
        },
    };

    const parametricPresetSelect = document.getElementById('parametric-preset-select');
    if (parametricPresetSelect) {
        parametricPresetSelect.addEventListener('change', () => {
            const presetKey = parametricPresetSelect.value;
            if (!presetKey) return; // "Custom" selected

            // Check for M/S preset first (replaces entire band array)
            const msPreset = MS_PRESETS[presetKey];
            if (msPreset) {
                eq.parametricBands = msPreset.bands.map((b) => ({ ...b }));
                eq.setActiveBands(eq.parametricBands);
                eq.applyBandsToAudio(eq.parametricBands);
                eq.renderBandControls(eq.parametricBands);
                eq.computeCorrectedCurve();
                eq.drawAutoEQGraph();
                return;
            }

            // Standard gain-only preset
            eq.ensureParametricBands();
            const bandCount = eq.parametricBands.length;
            const presets = getPresetsForBandCount(bandCount);
            const preset = presets[presetKey];
            if (!preset) return;

            eq.parametricBands.forEach((band, i) => {
                band.gain = preset.gains[i] || 0;
                band.channel = 'stereo';
                band.type = 'peaking';
            });

            eq.applyBandsToAudio(eq.parametricBands);
            eq.renderBandControls(eq.parametricBands);
            eq.computeCorrectedCurve();
            eq.drawAutoEQGraph();
        });
    }

    // Parametric EQ Profile Save/Load/Render
    const PARAMETRIC_PROFILES_KEY = 'parametric-eq-profiles';
    eq.PARAMETRIC_ACTIVE_KEY = 'parametric-eq-active-profile';

    eq.getParametricProfiles = () => {
        try {
            return JSON.parse(localStorage.getItem(PARAMETRIC_PROFILES_KEY)) || {};
        } catch {
            return {};
        }
    };

    eq.renderParametricProfiles = () => {
        const grid = document.getElementById('parametric-saved-grid');
        const countEl = document.getElementById('parametric-saved-count');
        if (!grid) return;

        const profiles = eq.getParametricProfiles();
        const activeId = localStorage.getItem(eq.PARAMETRIC_ACTIVE_KEY);
        const keys = Object.keys(profiles);
        if (countEl) countEl.textContent = keys.length;
        grid.innerHTML = '';

        keys.forEach((id) => {
            const profile = profiles[id];
            const { card, preview } = eq.createProfileCard({
                name: profile.name,
                details: `${profile.bandCount || '?'} Bands`,
                isActive: id === activeId,
                onLoad: () => {
                    eq.parametricBands = profile.bands.map((b) => ({ ...b }));
                    eq.applyBandsToAudio(eq.parametricBands);
                    eq.renderBandControls(eq.parametricBands);
                    eq.computeCorrectedCurve();
                    eq.drawAutoEQGraph();
                    localStorage.setItem(eq.PARAMETRIC_ACTIVE_KEY, id);
                    if (parametricPresetSelect) parametricPresetSelect.value = '';
                    eq.renderParametricProfiles();
                },
                onDelete: () => {
                    const all = eq.getParametricProfiles();
                    delete all[id];
                    localStorage.setItem(PARAMETRIC_PROFILES_KEY, JSON.stringify(all));
                    if (localStorage.getItem(eq.PARAMETRIC_ACTIVE_KEY) === id)
                        localStorage.removeItem(eq.PARAMETRIC_ACTIVE_KEY);
                    eq.renderParametricProfiles();
                },
            });
            grid.appendChild(card);

            // Draw mini graph
            requestAnimationFrame(() => {
                eq.drawBandsPreview(preview, profile.bands);
            });
        });
    };

    // Save parametric profile
    const parametricSaveBtn = document.getElementById('parametric-save-btn');
    const parametricProfileName = document.getElementById('parametric-profile-name');
    if (parametricSaveBtn) {
        parametricSaveBtn.addEventListener('click', () => {
            if (!eq.parametricBands || eq.parametricBands.length === 0) return;
            const name = parametricProfileName ? parametricProfileName.value.trim() : '';
            if (!name) return;

            const profiles = eq.getParametricProfiles();
            const id = 'peq_' + Date.now();
            profiles[id] = {
                name,
                bands: eq.parametricBands.map((b) => ({ ...b })),
                bandCount: eq.parametricBands.length,
                preamp: equalizerSettings.getPreamp(),
                createdAt: Date.now(),
            };
            localStorage.setItem(PARAMETRIC_PROFILES_KEY, JSON.stringify(profiles));
            localStorage.setItem(eq.PARAMETRIC_ACTIVE_KEY, id);
            if (parametricProfileName) parametricProfileName.value = '';
            eq.renderParametricProfiles();
        });
    }

    // Parametric EQ Import/Export
    const parametricExportBtn = document.getElementById('parametric-export-btn');
    const parametricImportBtn = document.getElementById('parametric-import-btn');
    const parametricImportFile = document.getElementById('parametric-import-file');

    if (parametricExportBtn) {
        parametricExportBtn.addEventListener('click', () => {
            if (!eq.parametricBands || eq.parametricBands.length === 0) return;
            const preamp = equalizerSettings.getPreamp();
            const lines = [`Preamp: ${preamp.toFixed(1)} dB`];
            eq.parametricBands.forEach((band, i) => {
                const ft = band.type === 'lowshelf' ? 'LS' : band.type === 'highshelf' ? 'HS' : 'PK';
                lines.push(
                    `Filter ${i + 1}: ON ${ft} Fc ${Math.round(band.freq)} Hz Gain ${band.gain.toFixed(1)} dB Q ${band.q.toFixed(2)}`
                );
            });
            const text = lines.join('\n');
            downloadTextFile(text, 'parametric-eq.txt');
        });
    }

    if (parametricImportBtn && parametricImportFile) {
        parametricImportBtn.addEventListener('click', () => parametricImportFile.click());
        parametricImportFile.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    const text = event.target.result;
                    const bands = [];
                    let preamp = 0;
                    const lines = text.split('\n');
                    for (const line of lines) {
                        const preampMatch = line.match(/Preamp:\s*([-\d.]+)\s*dB/i);
                        if (preampMatch) {
                            preamp = parseFloat(preampMatch[1]);
                            continue;
                        }
                        const filterMatch = line.match(
                            /Filter\s+\d+:\s*ON\s+(\w+)\s+Fc\s+([\d.]+)\s*Hz\s+Gain\s+([-\d.]+)\s*dB\s+Q\s+([\d.]+)/i
                        );
                        if (filterMatch) {
                            const typeMap = {
                                PK: 'peaking',
                                LS: 'lowshelf',
                                LSC: 'lowshelf',
                                LSF: 'lowshelf',
                                HS: 'highshelf',
                                HSC: 'highshelf',
                                HSF: 'highshelf',
                            };
                            bands.push({
                                id: bands.length,
                                type: typeMap[filterMatch[1].toUpperCase()] || 'peaking',
                                freq: parseFloat(filterMatch[2]),
                                gain: parseFloat(filterMatch[3]),
                                q: parseFloat(filterMatch[4]),
                                enabled: true,
                            });
                        }
                    }
                    if (bands.length === 0) return;
                    // Importing while on the AutoEQ tab saves a reference AutoEQ
                    // profile instead of overwriting the Parametric EQ bands.
                    if (eq.currentMode === 'autoeq') {
                        eq.autoeqCurrentBands = bands.map((b, i) => ({ channel: 'stereo', ...b, id: i }));
                        const profileName = file.name.replace(/\.(txt|csv)$/i, '') || 'Imported';
                        const id = equalizerSettings.saveAutoEQProfile({
                            id: 'autoeq_' + Date.now(),
                            name: profileName,
                            headphoneName: profileName,
                            headphoneType: 'over-ear',
                            bandCount: bands.length,
                            bands: eq.autoeqCurrentBands.map((b) => ({ ...b })),
                            preamp,
                        });
                        if (id) equalizerSettings.setActiveAutoEQProfile(id);
                        eq.renderSavedProfiles();
                        eq.applyBandsToAudio(eq.autoeqCurrentBands);
                    } else {
                        eq.parametricBands = bands;
                        eq.applyBandsToAudio(eq.parametricBands);
                    }
                    equalizerSettings.setPreamp(preamp);
                    if (eq.eqPreampSlider) eq.eqPreampSlider.value = preamp;
                    if (eq.autoeqPreampValue) eq.autoeqPreampValue.textContent = `${preamp} dB`;
                    eq.renderBandControls(eq.parametricBands);
                    eq.computeCorrectedCurve();
                    eq.drawAutoEQGraph();
                    if (parametricPresetSelect) parametricPresetSelect.value = '';
                } catch (err) {
                    console.error('[PEQ Import] Failed:', err);
                }
            };
            reader.readAsText(file);
            e.target.value = '';
        });
    }
}
