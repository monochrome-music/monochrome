import { downloadTextFile } from '../../fileDownload.ts';
import { measureRoom } from './roomMeasurement.js';
import { addCustomTarget, bindResponseImport } from './responseImport.js';
import { SPEAKER_TARGETS } from '../../autoeq-data.js';
import { runAutoEqAlgorithm, calculateBiquadResponse } from '../../autoeq-engine.js';

/** Speaker channels, room measurement, and speaker AutoEQ. */
export function setupSpeakers(eq) {
    eq.speakerConfigSelect = document.getElementById('speaker-config-select');
    const speakerChannelTabsEl = document.getElementById('speaker-channel-tabs');
    const speakerMeasStatus = document.getElementById('speaker-measurement-status');
    const speakerImportMeasBtn = document.getElementById('speaker-import-measurement-btn');
    const speakerImportMeasFile = document.getElementById('speaker-import-measurement-file');
    const speakerClearMeasBtn = document.getElementById('speaker-clear-measurement-btn');
    const speakerTargetSelect = document.getElementById('speaker-target-select');
    const speakerImportTargetBtn = document.getElementById('speaker-import-target-btn');
    const speakerImportTargetFile = document.getElementById('speaker-import-target-file');
    const speakerBandCountSelect = document.getElementById('speaker-band-count');
    eq.speakerBassCutoff = document.getElementById('speaker-bass-cutoff');
    const speakerBassCutoffValue = document.getElementById('speaker-bass-cutoff-value');
    eq.speakerRoomLimit = document.getElementById('speaker-room-limit');
    const speakerRoomLimitValue = document.getElementById('speaker-room-limit-value');
    const speakerAutoEqBtn = document.getElementById('speaker-autoeq-btn');
    eq.speakerEqStatus = document.getElementById('speaker-eq-status');
    const speakerExportBtn = document.getElementById('speaker-export-btn');

    eq.getSpeakerChannel = () => eq.speakerChannels[eq.speakerActiveChannel];

    eq.renderSpeakerChannelTabs = () => {
        if (!speakerChannelTabsEl) return;
        const ids = eq.SPEAKER_CONFIGS[eq.speakerConfig];
        speakerChannelTabsEl.innerHTML = '';
        ids.forEach((id) => {
            const btn = document.createElement('button');
            btn.className = 'filter-chip' + (id === eq.speakerActiveChannel ? ' active' : '');
            btn.textContent = id;
            btn.dataset.tooltip = eq.SPEAKER_CHANNEL_LABELS[id];
            btn.setAttribute('aria-label', eq.SPEAKER_CHANNEL_LABELS[id]);
            if (eq.speakerChannels[id].measurement) btn.classList.add('has-data');
            btn.addEventListener('click', () => {
                eq.speakerActiveChannel = id;
                eq.renderSpeakerChannelTabs();
                eq.updateSpeakerUI();
                // Apply this channel's bands to audio + graph
                const ch = eq.getSpeakerChannel();
                eq.applyBandsToAudio(ch.bands);
                eq.renderBandControls(ch.bands);
                eq.drawAutoEQGraph();
            });
            speakerChannelTabsEl.appendChild(btn);
        });
    };

    eq.updateSpeakerUI = () => {
        const ch = eq.getSpeakerChannel();
        // Measurement status
        if (speakerMeasStatus) {
            speakerMeasStatus.textContent = ch.measurement ? `${ch.measurement.length} Points` : 'No Measurement';
            speakerMeasStatus.classList.toggle('loaded', !!ch.measurement);
        }
        if (speakerClearMeasBtn) speakerClearMeasBtn.style.display = ch.measurement ? '' : 'none';
        if (speakerAutoEqBtn) speakerAutoEqBtn.disabled = !ch.measurement;
        // Target
        if (speakerTargetSelect) speakerTargetSelect.value = ch.targetId;
        // Preamp
    };

    // Config change
    if (eq.speakerConfigSelect) {
        eq.speakerConfigSelect.addEventListener('change', () => {
            eq.speakerConfig = eq.speakerConfigSelect.value;
            const ids = eq.SPEAKER_CONFIGS[eq.speakerConfig];
            if (!ids.includes(eq.speakerActiveChannel)) eq.speakerActiveChannel = ids[0];
            eq.renderSpeakerChannelTabs();
            eq.updateSpeakerUI();
        });
    }

    const showSpeakerStatus = (message) => {
        if (eq.speakerEqStatus) eq.speakerEqStatus.textContent = message;
    };

    bindResponseImport({
        button: speakerImportMeasBtn,
        input: speakerImportMeasFile,
        kind: 'Measurement',
        onError: showSpeakerStatus,
        onPoints: (points) => {
            eq.getSpeakerChannel().measurement = points;
            eq.updateSpeakerUI();
            eq.renderSpeakerChannelTabs();
            eq.drawAutoEQGraph();
            showSpeakerStatus('');
        },
    });

    // Clear measurement
    if (speakerClearMeasBtn) {
        speakerClearMeasBtn.addEventListener('click', () => {
            eq.getSpeakerChannel().measurement = null;
            eq.updateSpeakerUI();
            eq.renderSpeakerChannelTabs();
            eq.drawAutoEQGraph();
        });
    }

    // Pink noise room measurement
    const speakerMeasureBtn = document.getElementById('speaker-measure-btn');
    const speakerMeasureAllBtn = document.getElementById('speaker-measure-all-btn');

    const runMeasurement = async (label, store) => {
        const buttons = [speakerMeasureBtn, speakerMeasureAllBtn].filter(Boolean);
        buttons.forEach((button) => (button.disabled = true));
        const setStatus = (text) => {
            if (speakerMeasStatus) speakerMeasStatus.textContent = text;
        };
        setStatus('Requesting Mic…');
        speakerMeasStatus?.classList.remove('loaded');
        try {
            const curve = await measureRoom((percent) => setStatus(`${label}… ${percent}%`));
            const result = store(curve);
            eq.updateSpeakerUI();
            eq.renderSpeakerChannelTabs();
            eq.computeCorrectedCurve();
            eq.drawAutoEQGraph();
            setStatus(result);
        } catch (err) {
            console.error('[Speaker Measure]', err);
            setStatus(
                err.name === 'NotAllowedError'
                    ? 'Microphone Blocked. Allow It in Your Browser.'
                    : 'Measure Failed. Try Again.'
            );
        } finally {
            buttons.forEach((button) => (button.disabled = false));
        }
    };

    speakerMeasureBtn?.addEventListener('click', () =>
        runMeasurement('Measuring', (curve) => {
            eq.getSpeakerChannel().measurement = curve;
            return `${curve.length} Points (Measured)`;
        })
    );

    // Plays the noise once and gives every active channel the same measurement
    speakerMeasureAllBtn?.addEventListener('click', () =>
        runMeasurement('Measuring All', (curve) => {
            const activeIds = eq.SPEAKER_CONFIGS[eq.speakerConfig];
            activeIds.forEach((id) => {
                eq.speakerChannels[id].measurement = curve.map((point) => ({ ...point }));
            });
            return `${curve.length} Points → ${activeIds.length} Channels`;
        })
    );

    // AutoEQ All - runs AutoEQ on every active channel that has a measurement
    const speakerAutoEqAllBtn = document.getElementById('speaker-autoeq-all-btn');
    if (speakerAutoEqAllBtn) {
        speakerAutoEqAllBtn.addEventListener('click', () => {
            const activeIds = eq.SPEAKER_CONFIGS[eq.speakerConfig];
            const measuredIds = activeIds.filter((id) => eq.speakerChannels[id].measurement);
            if (measuredIds.length === 0) return;

            speakerAutoEqAllBtn.disabled = true;
            if (speakerAutoEqBtn) speakerAutoEqBtn.disabled = true;
            if (eq.speakerEqStatus) eq.speakerEqStatus.textContent = 'Running All…';

            setTimeout(() => {
                const bandCount = speakerBandCountSelect ? parseInt(speakerBandCountSelect.value, 10) : 10;
                const bassCut = eq.speakerBassCutoff ? parseInt(eq.speakerBassCutoff.value, 10) : 40;
                const roomLim = eq.speakerRoomLimit ? parseInt(eq.speakerRoomLimit.value, 10) : 500;

                measuredIds.forEach((id) => {
                    const ch = eq.speakerChannels[id];
                    const targetEntry = SPEAKER_TARGETS.find((t) => t.id === ch.targetId);
                    const targetData = targetEntry?.data || [];

                    const bands = runAutoEqAlgorithm(ch.measurement, targetData, bandCount, roomLim, bassCut, 3.0);

                    let maxGain = 0;
                    for (let f = 20; f <= 20000; f *= 1.1) {
                        let total = 0;
                        bands.forEach((b) => {
                            if (b.enabled) total += calculateBiquadResponse(f, b);
                        });
                        if (total > maxGain) maxGain = total;
                    }
                    ch.bands = bands;
                    ch.preamp = maxGain > 0 ? parseFloat((-maxGain - 0.1).toFixed(1)) : 0;
                });

                // Refresh active channel UI
                const ch = eq.getSpeakerChannel();
                eq.applyBandsToAudio(ch.bands);
                eq.renderBandControls(ch.bands);
                eq.updateSpeakerUI();
                eq.renderSpeakerChannelTabs();
                eq.computeCorrectedCurve();
                eq.drawAutoEQGraph();

                speakerAutoEqAllBtn.disabled = false;
                if (speakerAutoEqBtn) speakerAutoEqBtn.disabled = !ch.measurement;
                if (eq.speakerEqStatus) eq.speakerEqStatus.textContent = `${measuredIds.length} Channels Optimized`;
                setTimeout(() => {
                    if (eq.speakerEqStatus) eq.speakerEqStatus.textContent = '';
                }, 3000);
            }, 100);
        });
    }

    // Target change
    if (speakerTargetSelect) {
        speakerTargetSelect.addEventListener('change', () => {
            eq.getSpeakerChannel().targetId = speakerTargetSelect.value;
            eq.drawAutoEQGraph();
        });
    }

    bindResponseImport({
        button: speakerImportTargetBtn,
        input: speakerImportTargetFile,
        kind: 'Target',
        onError: showSpeakerStatus,
        onPoints: (points, file) => {
            const id = 'custom_speaker_target';
            addCustomTarget({ targets: SPEAKER_TARGETS, select: speakerTargetSelect, id, file, points });
            eq.getSpeakerChannel().targetId = id;
            eq.drawAutoEQGraph();
            showSpeakerStatus('');
        },
    });

    // Slider labels
    if (eq.speakerBassCutoff) {
        eq.speakerBassCutoff.addEventListener('input', () => {
            if (speakerBassCutoffValue) speakerBassCutoffValue.textContent = `${eq.speakerBassCutoff.value} Hz`;
            eq.drawAutoEQGraph();
        });
    }
    if (eq.speakerRoomLimit) {
        eq.speakerRoomLimit.addEventListener('input', () => {
            if (speakerRoomLimitValue) speakerRoomLimitValue.textContent = `${eq.speakerRoomLimit.value} Hz`;
            eq.drawAutoEQGraph();
        });
    }
    // AutoEQ per channel
    if (speakerAutoEqBtn) {
        speakerAutoEqBtn.addEventListener('click', () => {
            const ch = eq.getSpeakerChannel();
            if (!ch.measurement) return;
            speakerAutoEqBtn.disabled = true;
            if (eq.speakerEqStatus) eq.speakerEqStatus.textContent = 'Running…';

            setTimeout(() => {
                const targetEntry = SPEAKER_TARGETS.find((t) => t.id === ch.targetId);
                const targetData = targetEntry?.data || [];
                const bandCount = speakerBandCountSelect ? parseInt(speakerBandCountSelect.value, 10) : 10;
                const bassCut = eq.speakerBassCutoff ? parseInt(eq.speakerBassCutoff.value, 10) : 40;
                const roomLim = eq.speakerRoomLimit ? parseInt(eq.speakerRoomLimit.value, 10) : 500;

                const sampleRate = eq.autoeqSampleRate ? parseInt(eq.autoeqSampleRate.value, 10) : 48000;
                const bands = runAutoEqAlgorithm(
                    ch.measurement,
                    targetData,
                    bandCount,
                    roomLim,
                    bassCut,
                    3.0,
                    sampleRate
                );

                // Auto preamp
                let maxGain = 0;
                for (let f = 20; f <= 20000; f *= 1.1) {
                    let total = 0;
                    bands.forEach((b) => {
                        if (b.enabled) total += calculateBiquadResponse(f, b, sampleRate);
                    });
                    if (total > maxGain) maxGain = total;
                }
                const autoPreamp = maxGain > 0 ? parseFloat((-maxGain - 0.1).toFixed(1)) : 0;

                ch.bands = bands;
                ch.preamp = autoPreamp;

                eq.applyBandsToAudio(bands);
                eq.renderBandControls(bands);
                eq.updateSpeakerUI();
                eq.renderSpeakerChannelTabs();
                eq.computeCorrectedCurve();
                eq.drawAutoEQGraph();

                speakerAutoEqBtn.disabled = false;
                if (eq.speakerEqStatus) eq.speakerEqStatus.textContent = `${eq.speakerActiveChannel} Optimized`;
                setTimeout(() => {
                    if (eq.speakerEqStatus) eq.speakerEqStatus.textContent = '';
                }, 3000);
            }, 100);
        });
    }

    // Export all channels as JSON
    if (speakerExportBtn) {
        speakerExportBtn.addEventListener('click', () => {
            const activeIds = eq.SPEAKER_CONFIGS[eq.speakerConfig];
            const data = {
                config: eq.speakerConfig,
                channels: activeIds.map((id) => {
                    const ch = eq.speakerChannels[id];
                    return {
                        id,
                        label: eq.SPEAKER_CHANNEL_LABELS[id],
                        preamp: ch.preamp,
                        filters: ch.bands
                            .filter((b) => b.enabled)
                            .map((b) => ({
                                type: b.type,
                                freq: b.freq,
                                gain: b.gain,
                                q: b.q,
                            })),
                    };
                }),
            };
            downloadTextFile(
                JSON.stringify(data, null, 2),
                `SpeakerEQ_${eq.speakerConfig}_${new Date().toISOString().slice(0, 10)}.json`,
                'application/json'
            );
        });
    }

    // Import EQ settings from JSON
    const speakerImportBtn = document.getElementById('speaker-import-btn');
    const speakerImportFile = document.getElementById('speaker-import-file');
    if (speakerImportBtn && speakerImportFile) {
        speakerImportBtn.addEventListener('click', () => speakerImportFile.click());
        speakerImportFile.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            try {
                const text = await file.text();
                const data = JSON.parse(text);
                if (!data.config || !Array.isArray(data.channels)) {
                    throw new Error('Invalid JSON Format');
                }
                // Change config if different
                if (data.config !== eq.speakerConfig) {
                    eq.speakerConfig = data.config;
                    if (eq.speakerConfigSelect) eq.speakerConfigSelect.value = eq.speakerConfig;
                }
                // Load channels
                data.channels.forEach((ch) => {
                    if (eq.speakerChannels[ch.id]) {
                        eq.speakerChannels[ch.id].preamp = ch.preamp || 0;
                        eq.speakerChannels[ch.id].bands = ch.filters.map((f) => ({
                            enabled: true,
                            type: f.type,
                            freq: f.freq,
                            gain: f.gain,
                            q: f.q,
                        }));
                    }
                });
                // Update UI
                eq.speakerActiveChannel = eq.SPEAKER_CONFIGS[eq.speakerConfig][0];
                eq.renderSpeakerChannelTabs();
                eq.setEQMode('speaker');
                if (eq.speakerEqStatus) eq.speakerEqStatus.textContent = `Loaded: ${data.channels.length} Channels`;
                setTimeout(() => {
                    if (eq.speakerEqStatus) eq.speakerEqStatus.textContent = '';
                }, 2000);
            } catch (err) {
                if (eq.speakerEqStatus) eq.speakerEqStatus.textContent = `Error: ${err.message}`;
            }
            speakerImportFile.value = '';
        });
    }
}
