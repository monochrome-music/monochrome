interface HowTo {
    title: string;
    steps: string[];
    tips: string[];
}

type HowToMode = 'legacy' | 'autoeq' | 'parametric' | 'speaker';

const EQ_HOWTO: Record<HowToMode, HowTo> = {
    legacy: {
        title: 'Legacy EQ - Graphic Equalizer',
        steps: [
            'Set the number of bands (3-32) and frequency range (Min/Max Hz) at the top to customize the equalizer layout.',
            'Drag the sliders to boost or cut each frequency band. Bands are spaced logarithmically across your range.',
            'Pick a preset (Bass Boost, Rock, Vocal, etc.) as a starting point - presets auto-scale to your band count.',
            'Adjust the preamp slider to raise or lower the overall level - reduce it if you hear distortion from large boosts.',
            'Save your own custom presets with a name so you can recall them later.',
            "Export saves the EQ in EqualizerAPO text format. Export APO saves a GraphicEQ config line you can paste directly into Equalizer APO's config.txt.",
            'Import loads EQ settings from EqualizerAPO text files or simple frequency/gain CSV files - points are mapped to your current bands automatically.',
            'Click Reset to flatten all bands back to 0 dB.',
        ],
        tips: ['Tip: Cut problem frequencies rather than boosting others - it sounds cleaner and avoids clipping.'],
    },
    autoeq: {
        title: 'AutoEQ - Headphone Correction',
        steps: [
            'Select your headphone by searching the database.',
            'Pick a target curve - Harman is the most popular.',
            'Adjust filter bands (more = finer correction, 10 is a good default).',
            "Click Run AutoEQ - the algorithm generates parametric filters that shape your headphone's response toward the target.",
            'The corrected curve on the graph shows the predicted result.',
            'Save the profile so you can switch between headphones instantly.',
        ],
        tips: ['Tip: Use Auto Preamp to prevent clipping from positive EQ gains.'],
    },
    parametric: {
        title: 'Parametric EQ - Manual Control',
        steps: [
            'Each band supports Peaking, Low Shelf, and High Shelf filter types with frequency, gain, and Q (bandwidth).',
            'Set each band to Stereo, Mid, or Side to choose which part of the stereo image it affects.',
            'Use Add Band and the remove buttons to change the number of filters.',
            'Import/Export settings in EqualizerAPO format for use in other apps.',
        ],
        tips: [
            'Tip: Lower Q = wider curve, higher Q = narrower surgical cut.',
            'Mid/Side tips: Set a band to Mid to EQ only the center image (vocals, bass, kick). Set it to Side to EQ only the stereo width (reverb, ambience, panned instruments). Try cutting low-end on Side below 200 Hz for tighter, mono-compatible bass - or boost presence on Mid around 2-5 kHz to bring vocals forward without touching the sides.',
        ],
    },
    speaker: {
        title: 'Speaker EQ - Room Correction',
        steps: [
            'Select your speaker config (2.0, 5.1, or 7.1).',
            'Click a channel tab (Front L, Front R, etc.) to work on one speaker at a time.',
            'Measure: click the mic button - pink noise plays for 5 seconds while your microphone captures the room response. Or import a measurement file from REW or similar.',
            'Pick a target - Harman In-Room is recommended for speakers.',
            "Set Bass Limit (don't EQ below this) and Room Limit (don't EQ above this) - the lines on the graph show the active range.",
            'Click AutoEQ to generate correction filters for that channel.',
            'Fine-tune the filters in the band list below.',
            'Repeat for each channel, then Export JSON with all channels.',
        ],
        tips: ['Tip: Place your mic at the listening position. Measure each speaker separately for best results.'],
    },
};

export const howToFor = (mode: string): HowTo | null => (mode in EQ_HOWTO ? EQ_HOWTO[mode as HowToMode] : null);
