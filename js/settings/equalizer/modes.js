import { audioContextManager } from '../../audio-context.js';
import { equalizerSettings } from '../../storage.js';

/** Switches between the graphic, parametric, AutoEQ, and speaker modes. */
export function setupModes(eq) {
    eq.SPEAKER_CONFIGS = {
        '2.0': ['FL', 'FR'],
        5.1: ['FL', 'FR', 'C', 'LFE', 'SL', 'SR'],
        7.1: ['FL', 'FR', 'C', 'LFE', 'SL', 'SR', 'SBL', 'SBR'],
    };
    eq.SPEAKER_CHANNEL_LABELS = {
        FL: 'Front L',
        FR: 'Front R',
        C: 'Center',
        LFE: 'Sub',
        SL: 'Surr L',
        SR: 'Surr R',
        SBL: 'Back L',
        SBR: 'Back R',
    };
    eq.speakerConfig = '2.0';
    eq.speakerActiveChannel = 'FL';
    eq.speakerChannels = {};
    // Initialize all channels
    Object.keys(eq.SPEAKER_CHANNEL_LABELS).forEach((id) => {
        eq.speakerChannels[id] = {
            measurement: null,
            targetId: 'harman_room',
            bands: Array.from({ length: 10 }, (_, i) => ({
                id: i,
                type: 'peaking',
                freq: Math.round(100 * Math.pow(2, i)),
                gain: 0,
                q: 1.41,
                enabled: true,
                channel: 'stereo',
            })),
            preamp: 0,
        };
    });

    // Mode Toggle: AutoEQ vs Parametric EQ vs Speaker EQ
    const modeButtons = document.querySelectorAll('.autoeq-mode-btn');
    eq.EQ_MODE_KEY = 'eq-active-mode';
    eq.currentMode = 'autoeq';

    const speakerSection = document.getElementById('speaker-eq-section');

    eq.setEQMode = (mode) => {
        eq.currentMode = mode;
        localStorage.setItem(eq.EQ_MODE_KEY, mode);
        modeButtons.forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));

        const graphSection = document.querySelector('.autoeq-graph-section');
        const controlsSection = document.querySelector('.autoeq-controls-section');
        const savedSection = document.getElementById('autoeq-saved-section');
        const databaseSection = document.getElementById('autoeq-database-section');
        const filtersSection = document.getElementById('autoeq-filters-section');
        const filtersContent = document.getElementById('autoeq-filters-content');
        const presetRow = document.getElementById('autoeq-preset-row');
        const parametricProfiles = document.getElementById('autoeq-parametric-profiles');
        const speakerSavedSection = document.getElementById('speaker-saved-section');
        const legacySection = document.getElementById('graphic-eq-section');

        // Reset interactive state on switch
        eq.draggedNode = null;
        eq.hoveredNode = null;

        // Graph visible in all modes except legacy
        if (graphSection) graphSection.style.display = mode === 'legacy' ? 'none' : '';
        // Legend only relevant in modes with Original/Target/Corrected curves
        const graphLegend = document.querySelector('.autoeq-graph-legend');
        if (graphLegend) graphLegend.style.display = mode === 'autoeq' || mode === 'speaker' ? '' : 'none';
        // Only show shared AutoEq button in AutoEQ mode
        if (eq.autoeqRunBtn) eq.autoeqRunBtn.style.display = mode === 'autoeq' ? '' : 'none';

        // Hide all mode-specific sections first
        if (controlsSection) controlsSection.style.display = 'none';
        if (savedSection) savedSection.style.display = 'none';
        if (databaseSection) databaseSection.style.display = 'none';
        if (filtersSection) filtersSection.style.display = 'none';
        if (presetRow) presetRow.style.display = 'none';
        if (parametricProfiles) parametricProfiles.style.display = 'none';
        if (speakerSection) speakerSection.style.display = 'none';
        if (speakerSavedSection) speakerSavedSection.style.display = 'none';
        if (legacySection) legacySection.style.display = 'none';

        if (mode === 'legacy') {
            if (legacySection) legacySection.style.display = '';
            // Disable parametric EQ entirely - only graphic EQ active to save resources
            audioContextManager.isEQEnabled = false;
            audioContextManager.toggleGraphicEQ(equalizerSettings.isEnabled());
            equalizerSettings.setGraphicEqEnabled(true);
        } else {
            // Disable graphic EQ entirely - only parametric EQ active to save resources
            audioContextManager.isEQEnabled = equalizerSettings.isEnabled();
            audioContextManager.toggleGraphicEQ(false);
            equalizerSettings.setGraphicEqEnabled(false);
        }

        if (mode === 'autoeq') {
            if (controlsSection) controlsSection.style.display = '';
            if (savedSection) savedSection.style.display = '';
            if (databaseSection) databaseSection.style.display = '';
            if (filtersSection) filtersSection.style.display = '';

            if (eq.autoeqCurrentBands && eq.autoeqCurrentBands.length > 0) {
                eq.applyBandsToAudio(eq.autoeqCurrentBands);
                eq.renderBandControls(eq.autoeqCurrentBands);
            }
            eq.computeCorrectedCurve();
            eq.drawAutoEQGraph();
        } else if (mode === 'parametric') {
            if (filtersSection) filtersSection.style.display = '';
            if (filtersContent) filtersContent.style.display = 'flex';
            if (eq.autoeqFiltersCollapse) eq.autoeqFiltersCollapse.classList.remove('collapsed');
            if (presetRow) presetRow.style.display = '';
            if (parametricProfiles) parametricProfiles.style.display = '';

            eq.ensureParametricBands();
            eq.applyBandsToAudio(eq.parametricBands);
            eq.renderBandControls(eq.parametricBands);
            eq.renderParametricProfiles();
            eq.computeCorrectedCurve();
            eq.drawAutoEQGraph();
        } else if (mode === 'speaker') {
            if (speakerSection) speakerSection.style.display = '';
            if (speakerSavedSection) speakerSavedSection.style.display = '';
            if (filtersSection) filtersSection.style.display = '';
            if (filtersContent) filtersContent.style.display = 'flex';
            if (eq.autoeqFiltersCollapse) eq.autoeqFiltersCollapse.classList.remove('collapsed');

            // Apply active speaker channel bands
            const ch = eq.speakerChannels[eq.speakerActiveChannel];
            if (ch && ch.bands.length > 0) {
                eq.applyBandsToAudio(ch.bands);
                eq.renderBandControls(ch.bands);
            }
            eq.renderSpeakerChannelTabs();
            eq.renderSpeakerProfiles();
            eq.computeCorrectedCurve();
            eq.drawAutoEQGraph();
        }

        // Update tutorial tab if visible
        const hp = document.getElementById('eq-howto-panel');
        if (hp && hp.style.display !== 'none') {
            const tabs = {
                legacy: document.getElementById('eq-howto-legacy'),
                autoeq: document.getElementById('eq-howto-autoeq'),
                parametric: document.getElementById('eq-howto-parametric'),
                speaker: document.getElementById('eq-howto-speaker'),
            };
            Object.values(tabs).forEach((t) => {
                if (t) t.style.display = 'none';
            });
            if (tabs[mode]) tabs[mode].style.display = '';
        }
    };

    modeButtons.forEach((btn) => {
        btn.addEventListener('click', () => eq.setEQMode(btn.dataset.mode));
    });

    // How-To Tutorial Panel
    const howtoBtn = document.getElementById('eq-howto-btn');
    const howtoPanel = document.getElementById('eq-howto-panel');
    const howtoClose = document.getElementById('eq-howto-close');
    const howtoTabs = {
        legacy: document.getElementById('eq-howto-legacy'),
        autoeq: document.getElementById('eq-howto-autoeq'),
        parametric: document.getElementById('eq-howto-parametric'),
        speaker: document.getElementById('eq-howto-speaker'),
    };

    const updateHowtoTab = () => {
        Object.values(howtoTabs).forEach((t) => {
            if (t) t.style.display = 'none';
        });
        const active = howtoTabs[eq.currentMode];
        if (active) active.style.display = '';
    };

    if (howtoBtn && howtoPanel) {
        howtoBtn.addEventListener('click', () => {
            const visible = howtoPanel.style.display !== 'none';
            howtoPanel.style.display = visible ? 'none' : '';
            howtoBtn.setAttribute('aria-expanded', String(!visible));
            if (!visible) updateHowtoTab();
        });
    }
    if (howtoClose && howtoPanel) {
        howtoClose.addEventListener('click', () => {
            howtoPanel.style.display = 'none';
            howtoBtn?.setAttribute('aria-expanded', 'false');
        });
    }

    // Redraw graph when target/settings change
    if (eq.autoeqTargetSelect) {
        eq.autoeqTargetSelect.addEventListener('change', () => {
            if (eq.autoeqCurrentBands && eq.autoeqSelectedMeasurement) {
                eq.computeCorrectedCurve();
            }
            eq.drawAutoEQGraph();
        });
    }

    if (eq.autoeqBandCount) {
        eq.autoeqBandCount.addEventListener('change', () => eq.drawAutoEQGraph());
    }
    if (eq.autoeqMaxFreq) {
        eq.autoeqMaxFreq.addEventListener('change', () => eq.drawAutoEQGraph());
    }
    if (eq.autoeqSampleRate) {
        eq.autoeqSampleRate.addEventListener('change', () => {
            if (eq.autoeqCurrentBands && eq.autoeqSelectedMeasurement) {
                eq.computeCorrectedCurve();
            }
            eq.drawAutoEQGraph();
        });
    }
}
