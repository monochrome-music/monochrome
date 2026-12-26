import { prepareEqualizer } from './equalizer/context.js';
import { setupGraph } from './equalizer/graph.js';
import { setupGraphInteraction } from './equalizer/graphInteraction.js';
import { setupBandControls } from './equalizer/bandControls.js';
import { setupSavedProfiles } from './equalizer/savedProfiles.js';
import { setupHeadphoneDatabase } from './equalizer/headphoneDatabase.js';
import { setupAutoEqActions } from './equalizer/autoEqActions.js';
import { setupModes } from './equalizer/modes.js';
import { setupParametric } from './equalizer/parametric.js';
import { setupSpeakers } from './equalizer/speakers.js';
import { setupSpeakerProfiles } from './equalizer/speakerProfiles.js';
import { restoreEqualizer } from './equalizer/startup.js';

/**
 * Sets up the equalizer section of the audio settings. Every part adds its controls and functions to one shared object,
 * so the order below matters: a part may call a later part only after setup has finished.
 */
export async function initializePrecisionEqualizerSettings() {
    const eq = {};
    prepareEqualizer(eq);
    setupGraph(eq);
    setupGraphInteraction(eq);
    setupBandControls(eq);
    setupSavedProfiles(eq);
    setupHeadphoneDatabase(eq);
    setupAutoEqActions(eq);
    setupModes(eq);
    setupParametric(eq);
    setupSpeakers(eq);
    await setupSpeakerProfiles(eq);
    await restoreEqualizer(eq);
}
