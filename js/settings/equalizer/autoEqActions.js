import { downloadTextFile } from '../../fileDownload.ts';
import { addCustomTarget, bindResponseImport } from './responseImport.js';
import { TARGETS } from '../../autoeq-data.js';
import { runAutoEqAlgorithm } from '../../autoeq-engine.js';
import { formatCount } from '../../utils.js';
import { equalizerSettings } from '../../storage.js';
import { audioContextManager } from '../../audio-context.js';

/** Run AutoEQ, import measurements and targets, export bands, and set the preamp. */
export function setupAutoEqActions(eq) {
    if (eq.autoeqRunBtn) {
        eq.autoeqRunBtn.addEventListener('click', () => {
            if (!eq.autoeqSelectedMeasurement) return;

            eq.setAutoEQStatus('Running AutoEQ…', '');
            eq.autoeqRunBtn.disabled = true;

            setTimeout(() => {
                try {
                    const targetId = eq.autoeqTargetSelect ? eq.autoeqTargetSelect.value : 'harman_oe_2018';
                    const targetEntry = TARGETS.find((t) => t.id === targetId);
                    if (!targetEntry || !targetEntry.data || targetEntry.data.length === 0) {
                        eq.setAutoEQStatus('This Target Curve Is Not Valid. Choose Another Target.', 'error');
                        eq.autoeqRunBtn.disabled = false;
                        return;
                    }

                    const bandCount = eq.autoeqBandCount ? parseInt(eq.autoeqBandCount.value, 10) : 10;
                    const maxFreq = eq.autoeqMaxFreq ? parseInt(eq.autoeqMaxFreq.value, 10) : 16000;
                    const sampleRate = eq.autoeqSampleRate ? parseInt(eq.autoeqSampleRate.value, 10) : 48000;

                    const bands = runAutoEqAlgorithm(
                        eq.autoeqSelectedMeasurement,
                        targetEntry.data,
                        bandCount,
                        maxFreq,
                        20,
                        5.0,
                        sampleRate
                    );

                    if (!bands || bands.length === 0) {
                        eq.setAutoEQStatus('No Correction Needed', 'success');
                        eq.autoeqRunBtn.disabled = false;
                        return;
                    }

                    eq.autoeqCurrentBands = bands;
                    eq.computeCorrectedCurve();
                    eq.applyBandsToAudio(eq.autoeqCurrentBands);
                    eq.drawAutoEQGraph();
                    eq.renderBandControls(eq.autoeqCurrentBands);

                    const headphoneName = eq.autoeqSelectedEntry ? eq.autoeqSelectedEntry.name : 'Custom';
                    eq.setAutoEQStatus(`Applied ${formatCount(bands.length, 'Band')} for ${headphoneName}`, 'success');
                    eq.autoeqRunBtn.disabled = false;
                } catch (err) {
                    console.error('[AutoEQ] Algorithm failed:', err);
                    eq.setAutoEQStatus(`Could Not Run AutoEQ: ${err.message}`, 'error');
                    eq.autoeqRunBtn.disabled = false;
                }
            }, 50);
        });
    }

    const showImportError = (message) => eq.setAutoEQStatus(message, 'error');

    bindResponseImport({
        button: eq.autoeqImportBtn,
        input: eq.autoeqImportFile,
        kind: 'Measurement',
        onError: showImportError,
        onPoints: (points, file) => {
            eq.autoeqSelectedMeasurement = points;
            eq.autoeqSelectedEntry = { name: file.name.replace(/\.(txt|csv)$/i, ''), type: 'over-ear' };
            if (eq.autoeqRunBtn) eq.autoeqRunBtn.disabled = false;
            eq.drawAutoEQGraph();
            eq.setAutoEQStatus(`Imported ${points.length} Points From ${file.name}`, 'success');
        },
    });

    bindResponseImport({
        button: document.getElementById('autoeq-import-target-btn'),
        input: document.getElementById('autoeq-import-target-file'),
        kind: 'Target',
        onError: showImportError,
        onPoints: (points, file) => {
            const label = addCustomTarget({
                targets: TARGETS,
                select: eq.autoeqTargetSelect,
                id: 'custom_target',
                file,
                points,
            });
            eq.computeCorrectedCurve();
            eq.drawAutoEQGraph();
            eq.setAutoEQStatus(`Imported Target “${label}”`, 'success');
        },
    });

    // Download/Export Button
    if (eq.autoeqDownloadBtn) {
        eq.autoeqDownloadBtn.addEventListener('click', () => {
            if (!eq.autoeqCurrentBands || eq.autoeqCurrentBands.length === 0) {
                eq.setAutoEQStatus('Nothing to Export Yet. Run AutoEQ First.', 'error');
                return;
            }
            // Build EqualizerAPO / Peace format
            let lines = [`Preamp: ${eq.currentPreamp} dB`];
            eq.autoeqCurrentBands.forEach((band, i) => {
                if (!band.enabled) return;
                const type = band.type === 'peaking' ? 'PK' : band.type === 'lowshelf' ? 'LSC' : 'HSC';
                lines.push(
                    `Filter ${i + 1}: ON ${type} Fc ${Math.round(band.freq)} Hz Gain ${band.gain.toFixed(1)} dB Q ${band.q.toFixed(2)}`
                );
            });
            const exportText = lines.join('\n');
            downloadTextFile(exportText, `autoeq-${eq.autoeqSelectedEntry?.name || 'custom'}.txt`);
            eq.setAutoEQStatus('Exported', 'success');
        });
    }

    // Auto Preamp Compensation Toggle
    if (eq.autoPreampToggle) {
        eq.autoPreampToggle.addEventListener('change', () => {
            eq.autoPreampEnabled = eq.autoPreampToggle.checked;
            if (eq.autoPreampEnabled) {
                // Recalculate and apply auto preamp immediately
                const bands = eq.getActiveBands();
                if (bands && bands.length > 0) {
                    const maxGain = Math.max(0, ...bands.filter((b) => b.enabled).map((b) => b.gain));
                    const autoPreamp = maxGain > 0 ? -Math.round(maxGain * 10) / 10 : 0;
                    eq.currentPreamp = autoPreamp;
                    equalizerSettings.setPreamp(autoPreamp);
                    if (audioContextManager.setPreamp) audioContextManager.setPreamp(autoPreamp);
                    if (eq.eqPreampSlider) eq.eqPreampSlider.value = autoPreamp;
                    if (eq.autoeqPreampValue) eq.autoeqPreampValue.textContent = `${autoPreamp} dB`;
                }
            } else {
                // Reset preamp to 0 dB
                eq.currentPreamp = 0;
                equalizerSettings.setPreamp(0);
                if (audioContextManager.setPreamp) audioContextManager.setPreamp(0);
                if (eq.eqPreampSlider) eq.eqPreampSlider.value = 0;
                if (eq.autoeqPreampValue) eq.autoeqPreampValue.textContent = '0 dB';
            }
        });
    }

    // Preamp Slider
    if (eq.eqPreampSlider) {
        eq.eqPreampSlider.value = eq.currentPreamp;
        if (eq.autoeqPreampValue) eq.autoeqPreampValue.textContent = `${eq.currentPreamp} dB`;

        eq.eqPreampSlider.addEventListener('input', () => {
            // Manual preamp adjustment disables auto compensation
            if (eq.autoPreampEnabled) {
                eq.autoPreampEnabled = false;
                if (eq.autoPreampToggle) eq.autoPreampToggle.checked = false;
            }
            const val = parseFloat(eq.eqPreampSlider.value);
            eq.currentPreamp = val;
            equalizerSettings.setPreamp(val);
            if (eq.autoeqPreampValue) eq.autoeqPreampValue.textContent = `${val} dB`;
            if (audioContextManager.setPreamp) audioContextManager.setPreamp(val);
        });
    }
}
