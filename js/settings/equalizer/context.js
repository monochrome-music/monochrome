import { equalizerSettings } from '../../storage.js';
import { POPULAR_HEADPHONES } from '../../autoeq-importer.js';

/** Looks up the controls and holds the curves and bands every mode shares. */
export function prepareEqualizer(eq) {
    eq.eqToggle = document.getElementById('equalizer-enabled-toggle');
    eq.eqContainer = document.getElementById('equalizer-container');
    eq.eqPreampSlider = document.getElementById('eq-preamp-slider');

    // AutoEQ State (kept when switching modes)
    eq.autoeqSelectedMeasurement = null;
    eq.autoeqSelectedEntry = null;
    eq.autoeqCurrentBands = null; // AutoEQ-generated bands
    eq.autoeqCorrectedCurve = null;
    eq.currentPreamp = equalizerSettings.getPreamp();

    // Parametric EQ State (separate from AutoEQ, kept when switching modes)
    eq.parametricBands = null;

    // Interactive graph state
    eq.draggedNode = null;
    eq.hoveredNode = null;
    eq.graphAnimFrame = null;

    // dB zoom state (half-range values, user-adjustable via scroll on Y axis)
    eq.graphDbHalfAutoEQ = 16;
    eq.graphDbHalfParametric = 16;

    /** Get the active bands for the current mode */
    eq.getActiveBands = () => {
        if (eq.currentMode === 'parametric') return eq.parametricBands;
        if (eq.currentMode === 'speaker') return eq.speakerChannels[eq.speakerActiveChannel]?.bands || null;
        return eq.autoeqCurrentBands;
    };
    /** Set the active bands for the current mode */
    eq.setActiveBands = (bands) => {
        if (eq.currentMode === 'parametric') eq.parametricBands = bands;
        else if (eq.currentMode === 'speaker') eq.speakerChannels[eq.speakerActiveChannel].bands = bands;
        else eq.autoeqCurrentBands = bands;
    };

    // DOM Elements
    eq.autoeqCanvas = document.getElementById('autoeq-response-canvas');
    eq.autoeqGraphWrapper = document.getElementById('autoeq-graph-wrapper');
    eq.autoeqHeadphoneSelect = document.getElementById('autoeq-headphone-select');
    eq.autoeqTargetSelect = document.getElementById('autoeq-target-select');
    eq.autoeqBandCount = document.getElementById('autoeq-band-count');
    eq.autoeqMaxFreq = document.getElementById('autoeq-max-freq');
    eq.autoeqSampleRate = document.getElementById('autoeq-sample-rate');

    // Safely set band count dropdown, ensuring the value matches an available option
    eq.setAutoeqBandCount = (count, bands) => {
        if (!eq.autoeqBandCount) return;
        const val = String(count || (bands && bands.length) || 10);
        eq.autoeqBandCount.value = val;
        // If value didn't match any option (dropdown shows blank), add it or fall back
        if (eq.autoeqBandCount.value !== val) {
            // Try using actual band count from the bands array
            if (bands && bands.length) {
                const bandsVal = String(bands.length);
                eq.autoeqBandCount.value = bandsVal;
                if (eq.autoeqBandCount.value === bandsVal) return;
            }
            // Fall back to default
            eq.autoeqBandCount.value = '10';
        }
    };
    eq.autoeqRunBtn = document.getElementById('autoeq-run-btn');
    eq.autoeqDownloadBtn = document.getElementById('autoeq-download-btn');
    eq.autoeqStatus = document.getElementById('autoeq-status');
    eq.autoeqImportBtn = document.getElementById('autoeq-import-measurement-btn');
    eq.autoeqImportFile = document.getElementById('autoeq-import-measurement-file');
    eq.autoeqSavedGrid = document.getElementById('autoeq-saved-grid');
    eq.autoeqSavedCount = document.getElementById('autoeq-saved-count');
    eq.autoeqProfileNameInput = document.getElementById('autoeq-profile-name');
    eq.autoeqSaveBtn = document.getElementById('autoeq-save-btn');
    eq.autoeqSavedCollapse = document.getElementById('autoeq-saved-collapse');
    eq.autoeqDatabaseList = document.getElementById('autoeq-database-list');
    eq.autoeqDatabaseCount = document.getElementById('autoeq-database-count');
    eq.autoeqFiltersToggle = document.getElementById('autoeq-filters-toggle');
    eq.autoeqFiltersContent = document.getElementById('autoeq-filters-content');
    eq.autoeqFiltersCollapse = document.getElementById('autoeq-filters-collapse');
    eq.autoeqBandsList = document.getElementById('autoeq-bands-list');
    eq.autoeqPreampValue = document.getElementById('autoeq-preamp-value');

    // Populate headphone select with popular models
    if (eq.autoeqHeadphoneSelect) {
        const optgroup = document.createElement('optgroup');
        optgroup.label = 'Popular';
        for (const hp of POPULAR_HEADPHONES) {
            const opt = document.createElement('option');
            opt.value = hp.name;
            opt.textContent = hp.name.replace(/\s*\([^)]*\)\s*$/, ''); // strip source suffix for clean display
            opt.dataset.type = hp.type;
            optgroup.appendChild(opt);
        }
        // Insert after the placeholder option
        eq.autoeqHeadphoneSelect.appendChild(optgroup);

        // When user picks a popular headphone from the dropdown, load it
        eq.autoeqHeadphoneSelect.addEventListener('change', async () => {
            const selected = eq.autoeqHeadphoneSelect.value;
            if (!selected) return;
            const popularEntry = POPULAR_HEADPHONES.find((hp) => hp.name === selected);
            if (popularEntry && (!eq.autoeqSelectedEntry || eq.autoeqSelectedEntry.name !== selected)) {
                await eq.loadHeadphoneEntry(popularEntry);
            }
        });
    }
}
