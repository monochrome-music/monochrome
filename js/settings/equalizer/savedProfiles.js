import { calculateBiquadResponse } from '../../autoeq-engine.js';
import { equalizerSettings } from '../../storage.js';
import { SVG_CHECK, SVG_BIN } from '../../icons.ts';
import { escapeHtml } from '../../utils.js';
import { TARGETS } from '../../autoeq-data.js';
import { audioContextManager } from '../../audio-context.js';

/** Visibility, status messages, and saved AutoEQ profiles with their previews. */
export function setupSavedProfiles(eq) {
    /**
     * Ensure parametric bands exist - creates default 10 log-spaced bands if none
     */
    eq.ensureParametricBands = () => {
        if (!eq.parametricBands || eq.parametricBands.length === 0) {
            const defaultBands = [];
            for (let i = 0; i < 10; i++) {
                const freq = 20 * Math.pow(20000 / 20, i / 9);
                defaultBands.push({
                    id: i,
                    type: 'peaking',
                    freq: Math.round(freq),
                    gain: 0,
                    q: 1.0,
                    enabled: true,
                    channel: 'stereo',
                });
            }
            eq.parametricBands = defaultBands;
            eq.applyBandsToAudio(eq.parametricBands);
        }
    };

    eq.updateEQContainerVisibility = (enabled) => {
        if (eq.eqContainer) {
            eq.eqContainer.style.display = enabled ? 'flex' : 'none';
            if (enabled) {
                // Ensure bands exist when EQ is enabled (fixes parametric mode without AutoEQ)
                if (eq.currentMode === 'parametric') {
                    eq.ensureParametricBands();
                    eq.applyBandsToAudio(eq.parametricBands);
                    eq.renderBandControls(eq.parametricBands);
                }
                requestAnimationFrame(eq.drawAutoEQGraph);
            }
        }
    };

    // Collapsible Sections
    // Saved Profiles collapse
    if (eq.autoeqSavedCollapse) {
        const savedGrid = document.getElementById('autoeq-saved-grid');
        eq.autoeqSavedCollapse.addEventListener('click', (e) => {
            e.stopPropagation();
            eq.autoeqSavedCollapse.classList.toggle('collapsed');
            if (savedGrid)
                savedGrid.style.display = eq.autoeqSavedCollapse.classList.contains('collapsed') ? 'none' : 'flex';
        });
    }

    // Parametric EQ Filters collapse
    if (eq.autoeqFiltersToggle) {
        eq.autoeqFiltersToggle.addEventListener('click', () => {
            if (eq.autoeqFiltersCollapse) eq.autoeqFiltersCollapse.classList.toggle('collapsed');
            if (eq.autoeqFiltersContent)
                eq.autoeqFiltersContent.style.display =
                    eq.autoeqFiltersContent.style.display === 'none' ? 'flex' : 'none';
        });
    }

    // Database section collapse
    const autoeqDatabaseToggle = document.getElementById('autoeq-database-toggle');
    const autoeqDatabaseCollapse = document.getElementById('autoeq-database-collapse');
    const autoeqDatabaseBody = document.getElementById('autoeq-database-body');
    if (autoeqDatabaseToggle) {
        autoeqDatabaseToggle.addEventListener('click', () => {
            if (autoeqDatabaseCollapse) autoeqDatabaseCollapse.classList.toggle('collapsed');
            if (autoeqDatabaseBody)
                autoeqDatabaseBody.style.display = autoeqDatabaseBody.style.display === 'none' ? '' : 'none';
            if (autoeqDatabaseCollapse) {
                const isExpanded = !autoeqDatabaseCollapse.classList.contains('collapsed');
                autoeqDatabaseCollapse.setAttribute('aria-expanded', String(isExpanded));
            }
        });
    }

    // Set Status Message
    eq.setAutoEQStatus = (msg, type = '') => {
        if (!eq.autoeqStatus) return;
        eq.autoeqStatus.textContent = msg;
        eq.autoeqStatus.className = 'autoeq-status' + (type ? ' ' + type : '');
    };

    // Downsample curve for profile storage
    eq.downsampleCurve = (data, maxPoints = 80) => {
        if (!data || data.length <= maxPoints) return data ? [...data] : [];
        const result = [];
        const step = data.length / maxPoints;
        for (let i = 0; i < maxPoints; i++) {
            result.push({ ...data[Math.floor(i * step)] });
        }
        return result;
    };

    // Mini-Graph Renderer for Profile Cards
    eq.drawMiniGraph = (canvas, measurementData, targetData, correctedData) => {
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0) {
            // Canvas not laid out yet - retry when it becomes visible
            const obs = new IntersectionObserver((entries, observer) => {
                if (entries[0].isIntersecting) {
                    observer.disconnect();
                    eq.drawMiniGraph(canvas, measurementData, targetData, correctedData);
                }
            });
            obs.observe(canvas);
            return;
        }

        canvas.width = rect.width * dpr;
        canvas.height = (rect.height || 60) * dpr;
        ctx.scale(dpr, dpr);
        const w = rect.width;
        const h = rect.height || 60;

        ctx.clearRect(0, 0, w, h);

        const drawMiniFill = (data, color) => {
            if (!data || data.length < 2) return;
            const allGains = data.map((p) => p.gain);
            const dMin = Math.min(...allGains) - 2;
            const dMax = Math.max(...allGains) + 2;
            const dRange = dMax - dMin || 1;

            ctx.beginPath();
            ctx.moveTo(0, h);
            for (let i = 0; i < data.length; i++) {
                const x = eq.freqToX(data[i].freq, w);
                const y = h - ((data[i].gain - dMin) / dRange) * h * 0.8 - h * 0.1;
                if (i === 0) ctx.lineTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.lineTo(w, h);
            ctx.closePath();
            ctx.fillStyle = color;
            ctx.globalAlpha = 0.2;
            ctx.fill();
            ctx.globalAlpha = 1;

            // Draw line
            ctx.beginPath();
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.5;
            for (let i = 0; i < data.length; i++) {
                const x = eq.freqToX(data[i].freq, w);
                const y = h - ((data[i].gain - dMin) / dRange) * h * 0.8 - h * 0.1;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.stroke();
        };

        if (measurementData) drawMiniFill(measurementData, eq.GRAPH_COLORS.original);
        if (targetData) drawMiniFill(targetData, eq.GRAPH_COLORS.target);
        if (correctedData) drawMiniFill(correctedData, eq.GRAPH_COLORS.corrected);
    };

    const BAND_PREVIEW_COLORS = [
        '#f472b6',
        '#fb923c',
        '#facc15',
        '#4ade80',
        '#22d3ee',
        '#818cf8',
        '#c084fc',
        '#f87171',
        '#34d399',
        '#60a5fa',
    ];

    eq.drawBandsPreview = (canvas, bands, sampleRate) => {
        if (!canvas || !bands || bands.length === 0) return;
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0) {
            const obs = new IntersectionObserver((entries, observer) => {
                if (entries[0].isIntersecting) {
                    observer.disconnect();
                    eq.drawBandsPreview(canvas, bands, sampleRate);
                }
            });
            obs.observe(canvas);
            return;
        }
        const sr = sampleRate || 48000;
        const ph = rect.height || 100;
        canvas.width = rect.width * dpr;
        canvas.height = ph * dpr;
        ctx.scale(dpr, dpr);
        const pw = rect.width;
        ctx.clearRect(0, 0, pw, ph);
        const mid = ph / 2;
        const dbRange = 12; // -12dB to +12dB

        // Draw each band as a filled blob
        bands.forEach((band, bi) => {
            if (!band.enabled || Math.abs(band.gain) < 0.1) return;
            const color = BAND_PREVIEW_COLORS[bi % BAND_PREVIEW_COLORS.length];
            const pts = [];
            for (let f = 20; f <= 20000; f *= 1.04) {
                const resp = calculateBiquadResponse(f, band, sr);
                pts.push({
                    x: eq.freqToX(f, pw),
                    y: mid - (Math.max(-dbRange, Math.min(dbRange, resp)) / dbRange) * mid * 0.9,
                });
            }
            if (!pts.length) return;

            ctx.beginPath();
            ctx.moveTo(pts[0].x, mid);
            pts.forEach((p) => ctx.lineTo(p.x, p.y));
            ctx.lineTo(pts[pts.length - 1].x, mid);
            ctx.closePath();
            ctx.fillStyle = color + '33';
            ctx.fill();

            ctx.beginPath();
            pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.5;
            ctx.globalAlpha = 0.85;
            ctx.stroke();
            ctx.globalAlpha = 1;
        });

        // Combined curve on top
        ctx.beginPath();
        let first = true;
        for (let f = 20; f <= 20000; f *= 1.04) {
            let total = 0;
            for (const b of bands) {
                if (b.enabled) total += calculateBiquadResponse(f, b, sr);
            }
            const x = eq.freqToX(f, pw);
            const y = mid - (Math.max(-dbRange, Math.min(dbRange, total)) / dbRange) * mid * 0.9;
            if (first) {
                ctx.moveTo(x, y);
                first = false;
            } else {
                ctx.lineTo(x, y);
            }
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 2;
        ctx.stroke();
    };

    // Saved Profiles Rendering
    /** Builds a saved profile card with an empty preview canvas. */
    eq.createProfileCard = ({ name, details, isActive, onLoad, onDelete }) => {
        const card = document.createElement('div');
        card.className = 'autoeq-profile-card' + (isActive ? ' active' : '');
        card.innerHTML = `
            <canvas class="autoeq-profile-preview"></canvas>
            <div class="autoeq-profile-info">
                <span class="autoeq-profile-active-icon">${SVG_CHECK(16)}</span>
                <span class="autoeq-profile-name">${escapeHtml(String(name || 'Unnamed'))}</span>
                <span class="autoeq-profile-meta">${escapeHtml(details)}</span>
            </div>
            <button class="btn-icon autoeq-profile-delete" data-tooltip="Delete Profile" aria-label="Delete Profile">${SVG_BIN(18)}</button>
        `;
        card.addEventListener('click', onLoad);
        card.querySelector('.autoeq-profile-delete').addEventListener('click', (e) => {
            e.stopPropagation();
            void onDelete();
        });
        return { card, preview: card.querySelector('canvas') };
    };

    eq.renderSavedProfiles = () => {
        if (!eq.autoeqSavedGrid) return;
        const profiles = equalizerSettings.getAutoEQProfiles();
        const activeId = equalizerSettings.getActiveAutoEQProfile();
        const keys = Object.keys(profiles);

        if (eq.autoeqSavedCount) eq.autoeqSavedCount.textContent = keys.length;
        eq.autoeqSavedGrid.innerHTML = '';

        if (keys.length === 0) return;

        keys.forEach((id) => {
            const profile = profiles[id];
            const { card, preview } = eq.createProfileCard({
                name: profile.name,
                details: `${profile.bandCount || '?'} Bands · ${profile.targetLabel || ''}`,
                isActive: id === activeId,
                onLoad: () => loadAutoEQProfile(id),
                onDelete: () => {
                    equalizerSettings.deleteAutoEQProfile(id);
                    eq.renderSavedProfiles();
                },
            });
            eq.autoeqSavedGrid.appendChild(card);

            // Draw mini preview using filter bands
            requestAnimationFrame(() => {
                eq.drawBandsPreview(preview, profile.bands, profile.sampleRate);
            });
        });
    };

    // Profile Save/Load
    const saveAutoEQProfile = (name) => {
        if (!eq.autoeqCurrentBands || !eq.autoeqSelectedMeasurement) return;

        const targetId = eq.autoeqTargetSelect ? eq.autoeqTargetSelect.value : 'harman_oe_2018';
        const targetEntry = TARGETS.find((t) => t.id === targetId);

        const profile = {
            id: 'autoeq_' + Date.now(),
            name: name || (eq.autoeqSelectedEntry ? eq.autoeqSelectedEntry.name : 'Custom'),
            headphoneName: eq.autoeqSelectedEntry ? eq.autoeqSelectedEntry.name : 'Custom',
            headphoneType: eq.autoeqSelectedEntry ? eq.autoeqSelectedEntry.type : 'over-ear',
            targetId,
            targetLabel: targetEntry ? targetEntry.label : targetId,
            bandCount:
                (eq.autoeqBandCount && eq.autoeqBandCount.value ? parseInt(eq.autoeqBandCount.value, 10) : null) ||
                eq.autoeqCurrentBands.length ||
                10,
            maxFreq: eq.autoeqMaxFreq ? parseInt(eq.autoeqMaxFreq.value, 10) : 16000,
            sampleRate: eq.autoeqSampleRate ? parseInt(eq.autoeqSampleRate.value, 10) : 48000,
            bands: eq.autoeqCurrentBands.map((b) => ({ ...b })),
            gains: audioContextManager.getGains ? audioContextManager.getGains() : [],
            preamp: equalizerSettings.getPreamp(),
            measurementData: eq.downsampleCurve(eq.autoeqSelectedMeasurement),
            targetData: eq.downsampleCurve(targetEntry?.data),
            correctedData: eq.downsampleCurve(eq.autoeqCorrectedCurve),
            createdAt: Date.now(),
        };

        const id = equalizerSettings.saveAutoEQProfile(profile);
        equalizerSettings.setActiveAutoEQProfile(id);
        eq.renderSavedProfiles();
        eq.setAutoEQStatus(`Saved “${name}”`, 'success');
    };

    /** Copies a saved profile into the AutoEQ state and its controls. */
    eq.restoreAutoEQProfile = (profile) => {
        eq.autoeqCurrentBands = profile.bands?.map((b) => ({ ...b })) || null;
        eq.autoeqCorrectedCurve = profile.correctedData ? [...profile.correctedData] : null;
        eq.autoeqSelectedMeasurement = profile.measurementData ? [...profile.measurementData] : null;
        eq.autoeqSelectedEntry = { name: profile.headphoneName, type: profile.headphoneType };

        if (eq.autoeqHeadphoneSelect) {
            const select = eq.autoeqHeadphoneSelect;
            if (![...select.options].some((option) => option.value === profile.headphoneName)) {
                select.add(new Option(profile.headphoneName.replace(/\s*\([^)]*\)\s*$/, ''), profile.headphoneName));
            }
            select.value = profile.headphoneName;
        }
        if (eq.autoeqTargetSelect) eq.autoeqTargetSelect.value = profile.targetId || 'harman_oe_2018';
        eq.setAutoeqBandCount(profile.bandCount, profile.bands);
        if (eq.autoeqMaxFreq) eq.autoeqMaxFreq.value = profile.maxFreq || 16000;
        if (eq.autoeqSampleRate) eq.autoeqSampleRate.value = profile.sampleRate || 48000;
    };

    const loadAutoEQProfile = (profileId) => {
        const profiles = equalizerSettings.getAutoEQProfiles();
        const profile = profiles[profileId];
        if (!profile) return;

        eq.restoreAutoEQProfile(profile);

        // Apply to audio
        eq.applyBandsToAudio(eq.autoeqCurrentBands);

        equalizerSettings.setActiveAutoEQProfile(profileId);
        eq.renderSavedProfiles();
        eq.renderBandControls(eq.autoeqCurrentBands);
        eq.drawAutoEQGraph();
        eq.setAutoEQStatus(`Loaded “${profile.name}”`, 'success');
    };

    // Save button
    if (eq.autoeqSaveBtn) {
        eq.autoeqSaveBtn.addEventListener('click', () => {
            const name = eq.autoeqProfileNameInput ? eq.autoeqProfileNameInput.value.trim() : '';
            if (!name) {
                eq.setAutoEQStatus('Enter a Profile Name First', 'error');
                return;
            }
            saveAutoEQProfile(name);
            if (eq.autoeqProfileNameInput) eq.autoeqProfileNameInput.value = '';
        });
    }
}
