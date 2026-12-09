// js/settings/graphicEqualizer.js
import { equalizerSettings } from '../storage.js';
import { audioContextManager, getPresetsForBandCount } from '../audio-context.js';
import { showConfirmDialog, showPromptDialog, showToast } from '../ui/components/index.js';

export function initializeGraphicEqualizerSettings() {
    // ========================================
    // Graphic Equalizer (Legacy EQ mode) - Configurable Bands
    // ========================================
    let geqBandCount = equalizerSettings.getGraphicEqBandCount();
    let geqFreqRange = equalizerSettings.getGraphicEqFreqRange();

    const formatGeqFreq = (freq) => {
        if (freq >= 10000) return (freq / 1000).toFixed(0) + 'K';
        if (freq >= 1000) return (freq / 1000).toFixed(freq % 1000 === 0 ? 0 : 1) + 'K';
        return freq.toString();
    };

    const generateGeqFrequencies = (count, min, max) => {
        const freqs = [];
        for (let i = 0; i < count; i++) {
            const t = i / (count - 1);
            let freq = Math.round(min * Math.pow(max / min, t));
            // Ensure strictly increasing - rounding can produce duplicates at high band counts
            if (freqs.length > 0 && freq <= freqs[freqs.length - 1]) {
                freq = freqs[freqs.length - 1] + 1;
            }
            freqs.push(freq);
        }
        return freqs;
    };

    let GEQ_FREQUENCIES = generateGeqFrequencies(geqBandCount, geqFreqRange.min, geqFreqRange.max);
    let GEQ_LABELS = GEQ_FREQUENCIES.map(formatGeqFreq);

    const geqBandsContainer = document.getElementById('graphic-eq-bands');
    const geqPreampSlider = document.getElementById('graphic-eq-preamp-slider');
    const geqPreampValue = document.getElementById('graphic-eq-preamp-value');
    const geqPresetSelect = document.getElementById('graphic-eq-preset-select');
    const geqResetBtn = document.getElementById('graphic-eq-reset-btn');

    const legacyGeqBandsContainer = document.getElementById('legacy-graphic-eq-bands');
    const legacyGeqPreampSlider = document.getElementById('legacy-graphic-eq-preamp-slider');
    const legacyGeqPreampValue = document.getElementById('legacy-graphic-eq-preamp-value');
    const legacyGeqPresetSelect = document.getElementById('legacy-graphic-eq-preset-select');
    const legacyGeqResetBtn = document.getElementById('legacy-graphic-eq-reset-btn');

    const geqBandCountInput = document.getElementById('legacy-geq-band-count');
    const geqFreqMinInput = document.getElementById('legacy-geq-freq-min');
    const geqFreqMaxInput = document.getElementById('legacy-geq-freq-max');

    const geqPreampSliders = [geqPreampSlider, legacyGeqPreampSlider].filter(Boolean);
    const geqPreampValues = [geqPreampValue, legacyGeqPreampValue].filter(Boolean);
    const geqPresetSelects = [geqPresetSelect, legacyGeqPresetSelect].filter(Boolean);

    let geqGains = equalizerSettings.getGraphicEqGains(geqBandCount) || new Array(geqBandCount).fill(0);
    let geqPreamp = equalizerSettings.getGraphicEqPreamp() || 0;
    const geqRange = equalizerSettings.getRange();

    // Sync all slider UIs across both containers
    const geqSyncAllSliders = () => {
        geqGains.forEach((g, i) => {
            ['geq', 'legacy-geq'].forEach((prefix) => {
                const sl = document.getElementById(`${prefix}-slider-${i}`);
                const vl = document.getElementById(`${prefix}-value-${i}`);
                if (sl) sl.value = g;
                if (vl) vl.textContent = `${g > 0 ? '+' : ''}${g.toFixed(1)}`;
            });
        });
    };

    // Build vertical slider bands into a container
    const buildGeqBands = (container, idPrefix) => {
        if (!container) return;
        container.innerHTML = '';
        GEQ_LABELS.forEach((_label, i) => {
            const band = document.createElement('div');
            band.className = 'graphic-eq-band';

            const valueLabel = document.createElement('span');
            valueLabel.className = 'graphic-eq-band-value';
            valueLabel.textContent = `${geqGains[i] > 0 ? '+' : ''}${geqGains[i].toFixed(1)}`;
            valueLabel.id = `${idPrefix}-value-${i}`;

            const sliderWrap = document.createElement('div');
            sliderWrap.className = 'graphic-eq-band-slider-wrap';

            const slider = document.createElement('input');
            slider.type = 'range';
            slider.min = geqRange.min;
            slider.max = geqRange.max;
            slider.step = '0.1';
            slider.value = geqGains[i];
            slider.id = `${idPrefix}-slider-${i}`;
            slider.setAttribute('aria-label', `${GEQ_LABELS[i]} Hz`);

            slider.addEventListener('input', () => {
                const gain = parseFloat(slider.value);
                geqGains[i] = gain;
                equalizerSettings.setGraphicEqGains(geqGains);
                audioContextManager.setGraphicEqBandGain(i, gain);
                geqSyncAllSliders();
                geqPresetSelects.forEach((s) => (s.value = ''));
            });

            sliderWrap.appendChild(slider);

            const freqLabel = document.createElement('span');
            freqLabel.className = 'graphic-eq-band-label';
            freqLabel.textContent = GEQ_LABELS[i];

            band.appendChild(valueLabel);
            band.appendChild(sliderWrap);
            band.appendChild(freqLabel);
            container.appendChild(band);
        });
    };

    buildGeqBands(geqBandsContainer, 'geq');
    buildGeqBands(legacyGeqBandsContainer, 'legacy-geq');

    // Wire up preamp sliders
    geqPreampSliders.forEach((slider) => {
        slider.value = geqPreamp;
        slider.addEventListener('input', () => {
            geqPreamp = parseFloat(slider.value);
            const text = `${geqPreamp.toFixed(1)} dB`;
            geqPreampValues.forEach((v) => (v.textContent = text));
            geqPreampSliders.forEach((s) => {
                if (s !== slider) s.value = geqPreamp;
            });
            equalizerSettings.setGraphicEqPreamp(geqPreamp);
            audioContextManager.setGraphicEqPreamp(geqPreamp);
        });
    });
    geqPreampValues.forEach((v) => (v.textContent = `${geqPreamp} dB`));

    // Wire up preset selects
    geqPresetSelects.forEach((select) => {
        select.addEventListener('change', () => {
            const key = select.value;
            if (!key) return;
            const presets = getPresetsForBandCount(geqBandCount);
            const preset = presets[key];
            if (!preset) return;
            geqGains = [...preset.gains];
            equalizerSettings.setGraphicEqGains(geqGains);
            audioContextManager.setGraphicEqAllGains(geqGains);
            geqSyncAllSliders();
            geqPresetSelects.forEach((s) => {
                if (s !== select) s.value = key;
            });
        });
    });

    // Wire up reset buttons
    [geqResetBtn, legacyGeqResetBtn].filter(Boolean).forEach((btn) => {
        btn.addEventListener('click', () => {
            geqGains = new Array(geqBandCount).fill(0);
            equalizerSettings.setGraphicEqGains(geqGains);
            audioContextManager.setGraphicEqAllGains(geqGains);
            geqSyncAllSliders();
            geqPresetSelects.forEach((s) => (s.value = 'flat'));
        });
    });

    // Band count and frequency range controls
    const rebuildGeq = () => {
        GEQ_FREQUENCIES = generateGeqFrequencies(geqBandCount, geqFreqRange.min, geqFreqRange.max);
        GEQ_LABELS = GEQ_FREQUENCIES.map(formatGeqFreq);
        buildGeqBands(geqBandsContainer, 'geq');
        buildGeqBands(legacyGeqBandsContainer, 'legacy-geq');
        geqSyncAllSliders();
    };

    if (geqBandCountInput) {
        geqBandCountInput.value = geqBandCount;
        geqBandCountInput.addEventListener('change', () => {
            const newCount = Math.max(3, Math.min(32, parseInt(geqBandCountInput.value, 10) || 16));
            geqBandCountInput.value = newCount;
            if (newCount === geqBandCount) return;
            geqGains = equalizerSettings.interpolateGains(geqGains, newCount);
            geqBandCount = newCount;
            equalizerSettings.setGraphicEqGains(geqGains);
            audioContextManager.setGraphicEqBandCount(newCount);
            rebuildGeq();
            geqPresetSelects.forEach((s) => (s.value = ''));
        });
    }

    if (geqFreqMinInput && geqFreqMaxInput) {
        geqFreqMinInput.value = geqFreqRange.min;
        geqFreqMaxInput.value = geqFreqRange.max;

        const handleFreqRangeChange = () => {
            const newMin = Math.max(10, Math.min(96000, parseInt(geqFreqMinInput.value, 10) || 25));
            const newMax = Math.max(10, Math.min(96000, parseInt(geqFreqMaxInput.value, 10) || 20000));
            geqFreqMinInput.value = newMin;
            geqFreqMaxInput.value = newMax;
            if (newMin >= newMax) return;
            if (newMin === geqFreqRange.min && newMax === geqFreqRange.max) return;
            geqFreqRange = { min: newMin, max: newMax };
            audioContextManager.setGraphicEqFreqRange(newMin, newMax);
            rebuildGeq();
        };

        geqFreqMinInput.addEventListener('change', handleFreqRangeChange);
        geqFreqMaxInput.addEventListener('change', handleFreqRangeChange);
    }

    // Legacy EQ Import / Export
    const parseGeqLabelFrequency = (label) => {
        const normalized = String(label).trim().toLowerCase().replace(/\s+/g, '');
        if (normalized.endsWith('khz')) {
            return Number.parseFloat(normalized.slice(0, -3)) * 1000;
        }
        const withoutHz = normalized.replace(/hz$/, '');
        if (withoutHz.endsWith('k')) {
            return Number.parseFloat(withoutHz.slice(0, -1)) * 1000;
        }
        return Number.parseFloat(withoutHz);
    };
    const legacyGeqExportBtn = document.getElementById('legacy-geq-export-btn');
    const legacyGeqExportCsvBtn = document.getElementById('legacy-geq-export-csv-btn');
    const legacyGeqImportBtn = document.getElementById('legacy-geq-import-btn');
    const legacyGeqImportFile = document.getElementById('legacy-geq-import-file');

    if (legacyGeqExportBtn) {
        legacyGeqExportBtn.addEventListener('click', () => {
            const lines = [`Preamp: ${geqPreamp.toFixed(1)} dB`];
            GEQ_FREQUENCIES.forEach((freq, i) => {
                // Q from octave spacing between adjacent bands
                const prev = GEQ_FREQUENCIES[Math.max(0, i - 1)];
                const next = GEQ_FREQUENCIES[Math.min(GEQ_FREQUENCIES.length - 1, i + 1)];
                const octaves = Math.log2(next / prev);
                const q =
                    octaves > 0
                        ? (Math.SQRT2 / (2 * Math.sinh((Math.LN2 / 2) * octaves))).toFixed(2)
                        : Math.SQRT2.toFixed(2);
                lines.push(`Filter ${i + 1}: ON PK Fc ${freq} Hz Gain ${geqGains[i].toFixed(1)} dB Q ${q}`);
            });
            const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'legacy-eq.txt';
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 0);
        });
    }

    if (legacyGeqExportCsvBtn) {
        legacyGeqExportCsvBtn.addEventListener('click', () => {
            const pairs = GEQ_FREQUENCIES.map((freq, i) => `${freq} ${geqGains[i].toFixed(1)}`).join('; ');
            const lines = [`Preamp: ${geqPreamp.toFixed(1)} dB`, `GraphicEQ: ${pairs}`];
            const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'legacy-eq-apo.txt';
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 0);
        });
    }

    if (legacyGeqImportBtn && legacyGeqImportFile) {
        legacyGeqImportBtn.addEventListener('click', () => legacyGeqImportFile.click());
        legacyGeqImportFile.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    const text = event.target.result;
                    const lines = text.split('\n');
                    let preamp = geqPreamp;
                    let hasPreamp = false;
                    const importedPoints = [];

                    for (const line of lines) {
                        const preampMatch = line.match(/Preamp:\s*([-\d.]+)\s*dB/i);
                        if (preampMatch) {
                            preamp = parseFloat(preampMatch[1]);
                            hasPreamp = true;
                            continue;
                        }
                        // EqualizerAPO format: Filter N: ON PK Fc XXXX Hz Gain X.X dB Q X.XX
                        const filterMatch = line.match(
                            /Filter\s+\d+:\s*ON\s+\w+\s+Fc\s+([\d.]+[kK]?)\s*(?:Hz)?\s+Gain\s+([+-]?[\d.]+)\s*dB/i
                        );
                        if (filterMatch) {
                            importedPoints.push({
                                freq: parseGeqLabelFrequency(filterMatch[1]),
                                gain: parseFloat(filterMatch[2]),
                            });
                            continue;
                        }
                        // Simple two-column format: freq gain (whitespace/tab/comma separated)
                        const simpleMatch = line.trim().match(/^([\d.]+)\s*([kK])?(?:Hz)?\s*[,\s\t]+([+-]?[\d.]+)/);
                        if (simpleMatch) {
                            importedPoints.push({
                                freq: parseGeqLabelFrequency(`${simpleMatch[1]}${simpleMatch[2] || ''}`),
                                gain: parseFloat(simpleMatch[3]),
                            });
                        }
                    }

                    if (importedPoints.length === 0) return;

                    // Filter out invalid frequencies (0, negative, NaN, Infinity)
                    const validPoints = importedPoints.filter(
                        (p) => Number.isFinite(p.freq) && p.freq > 0 && Number.isFinite(p.gain)
                    );
                    if (validPoints.length === 0) return;

                    // Sort by frequency
                    validPoints.sort((a, b) => a.freq - b.freq);

                    // Map imported points to the GEQ bands using nearest-frequency matching
                    const newGains = GEQ_FREQUENCIES.map((targetFreq) => {
                        // Find the closest imported point by log-frequency distance
                        let closest = validPoints[0];
                        let minDist = Math.abs(Math.log10(targetFreq) - Math.log10(closest.freq));
                        for (let j = 1; j < validPoints.length; j++) {
                            const dist = Math.abs(Math.log10(targetFreq) - Math.log10(validPoints[j].freq));
                            if (dist < minDist) {
                                minDist = dist;
                                closest = validPoints[j];
                            }
                        }
                        // Clamp to slider range
                        return Math.max(parseFloat(geqRange.min), Math.min(parseFloat(geqRange.max), closest.gain));
                    });

                    geqGains = newGains;
                    equalizerSettings.setGraphicEqGains(geqGains);
                    audioContextManager.setGraphicEqAllGains(geqGains);
                    geqSyncAllSliders();
                    if (hasPreamp) {
                        geqPreamp = Math.max(-20, Math.min(20, preamp));
                        equalizerSettings.setGraphicEqPreamp(geqPreamp);
                        audioContextManager.setGraphicEqPreamp(geqPreamp);
                        geqPreampSliders.forEach((s) => (s.value = geqPreamp));
                        geqPreampValues.forEach((v) => (v.textContent = `${geqPreamp.toFixed(1)} dB`));
                    }
                    geqPresetSelects.forEach((s) => {
                        s.value = '';
                        s.dispatchEvent(new Event('change'));
                    });
                } catch (err) {
                    console.error('[Legacy GEQ Import] Failed:', err);
                }
            };
            reader.readAsText(file);
            e.target.value = '';
        });
    }

    // Legacy EQ Custom Presets (Save / Delete)
    const LEGACY_GEQ_CUSTOM_PRESETS_KEY = 'monochrome-legacy-geq-custom-presets';
    // Migrate from old key if present
    try {
        const oldData = localStorage.getItem('legacy-geq-custom-presets');
        if (oldData && !localStorage.getItem(LEGACY_GEQ_CUSTOM_PRESETS_KEY)) {
            localStorage.setItem(LEGACY_GEQ_CUSTOM_PRESETS_KEY, oldData);
            localStorage.removeItem('legacy-geq-custom-presets');
        }
    } catch {
        /* ignore */
    }
    const legacyGeqSavePresetBtn = document.getElementById('legacy-geq-save-preset-btn');
    const legacyGeqDeletePresetBtn = document.getElementById('legacy-geq-delete-preset-btn');

    const getLegacyGeqCustomPresets = () => {
        try {
            const stored = localStorage.getItem(LEGACY_GEQ_CUSTOM_PRESETS_KEY);
            return stored ? JSON.parse(stored) : {};
        } catch {
            return {};
        }
    };

    const saveLegacyGeqCustomPresets = (presets) => {
        try {
            localStorage.setItem(LEGACY_GEQ_CUSTOM_PRESETS_KEY, JSON.stringify(presets));
        } catch (e) {
            console.error('[Legacy GEQ] Failed to save presets:', e);
            showToast('Failed to save preset. Storage may be full.', 'error');
        }
    };

    /** Rebuild custom preset options in all legacy GEQ preset dropdowns */
    const refreshLegacyGeqCustomPresetOptions = () => {
        const presets = getLegacyGeqCustomPresets();
        geqPresetSelects.forEach((select) => {
            // Remove existing custom options
            select.querySelectorAll('option[data-custom]').forEach((opt) => opt.remove());
            // Remove existing separator
            select.querySelectorAll('optgroup[data-custom-group]').forEach((g) => g.remove());

            const entries = Object.entries(presets);
            if (entries.length === 0) return;

            const group = document.createElement('optgroup');
            group.label = 'Custom Presets';
            group.setAttribute('data-custom-group', '');
            entries.forEach(([id, preset]) => {
                const opt = document.createElement('option');
                opt.value = id;
                opt.textContent = preset.name;
                opt.setAttribute('data-custom', '');
                group.appendChild(opt);
            });
            select.appendChild(group);
        });
    };

    // Populate custom presets on load
    refreshLegacyGeqCustomPresetOptions();

    /** Show/hide delete button based on whether a custom preset is selected */
    const updateDeleteBtnVisibility = () => {
        const val = legacyGeqPresetSelect?.value || '';
        const isCustom = val.startsWith('geq_custom_');
        if (legacyGeqDeletePresetBtn) {
            legacyGeqDeletePresetBtn.style.display = isCustom ? '' : 'none';
        }
    };

    // Update the preset change handler to also handle custom presets
    geqPresetSelects.forEach((select) => {
        select.addEventListener('change', () => {
            const key = select.value;
            if (!key) {
                updateDeleteBtnVisibility();
                return;
            }

            // Check custom presets first
            const customPresets = getLegacyGeqCustomPresets();
            if (customPresets[key]) {
                const gains = customPresets[key]?.gains;
                if (!Array.isArray(gains) || gains.length === 0) {
                    updateDeleteBtnVisibility();
                    return;
                }
                const adjusted =
                    gains.length !== geqBandCount ? equalizerSettings.interpolateGains(gains, geqBandCount) : gains;
                geqGains = adjusted.map((g) => {
                    const n = Number(g);
                    return Number.isFinite(n)
                        ? Math.max(parseFloat(geqRange.min), Math.min(parseFloat(geqRange.max), n))
                        : 0;
                });
                equalizerSettings.setGraphicEqGains(geqGains);
                audioContextManager.setGraphicEqAllGains(geqGains);
                geqSyncAllSliders();
                if (customPresets[key].preamp !== undefined) {
                    geqPreamp = customPresets[key].preamp;
                    equalizerSettings.setGraphicEqPreamp(geqPreamp);
                    audioContextManager.setGraphicEqPreamp(geqPreamp);
                    geqPreampSliders.forEach((s) => (s.value = geqPreamp));
                    geqPreampValues.forEach((v) => (v.textContent = `${geqPreamp.toFixed(1)} dB`));
                }
                geqPresetSelects.forEach((s) => {
                    if (s !== select) s.value = key;
                });
                updateDeleteBtnVisibility();
                return;
            }
            updateDeleteBtnVisibility();
        });
    });

    if (legacyGeqSavePresetBtn) {
        legacyGeqSavePresetBtn.addEventListener('click', async () => {
            const name = await showPromptDialog({
                title: 'Save EQ preset',
                label: 'Preset name',
                placeholder: 'My EQ preset',
                confirmLabel: 'Save',
            });
            if (!name || !name.trim()) return;
            const sanitized = name.trim().substring(0, 50);
            const presets = getLegacyGeqCustomPresets();
            const id = 'geq_custom_' + Date.now();
            presets[id] = {
                name: sanitized,
                gains: geqGains.map((g) => Math.round(g * 10) / 10),
                preamp: Math.round(geqPreamp * 10) / 10,
            };
            saveLegacyGeqCustomPresets(presets);
            refreshLegacyGeqCustomPresetOptions();
            geqPresetSelects.forEach((s) => (s.value = id));
            updateDeleteBtnVisibility();
        });
    }

    if (legacyGeqDeletePresetBtn) {
        legacyGeqDeletePresetBtn.addEventListener('click', async () => {
            const selected = legacyGeqPresetSelect?.value || '';
            if (!selected.startsWith('geq_custom_')) return;
            const presets = getLegacyGeqCustomPresets();
            const presetName = presets[selected]?.name || selected;
            if (
                !(await showConfirmDialog({
                    title: 'Delete preset',
                    message: `Delete preset "${presetName}"?`,
                    confirmLabel: 'Delete',
                    isDanger: true,
                }))
            ) {
                return;
            }
            delete presets[selected];
            saveLegacyGeqCustomPresets(presets);
            refreshLegacyGeqCustomPresetOptions();
            geqPresetSelects.forEach((s) => (s.value = ''));
            updateDeleteBtnVisibility();
        });
    }

}
