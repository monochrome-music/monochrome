import stretchWorkletUrl from '../node_modules/signalsmith-stretch/SignalsmithStretch.js?url';

const RAMP_SECONDS = 0.03;
const REVERB_SECONDS = 2.8;
// Bass and air stay in place while the band between them, where voices sit, is turned down
const VOICE_LOW_HZ = 160;
const VOICE_HIGH_HZ = 8000;

const createStereoGain = (context) => {
    const node = context.createGain();
    node.channelCount = 2;
    node.channelCountMode = 'explicit';
    node.channelInterpretation = 'speakers';
    return node;
};

const setParam = (context, param, value) => param.setTargetAtTime(value, context.currentTime, RAMP_SECONDS);

/** Turns down what both channels share between bass and treble, which is where lead vocals are mixed. */
export function createVocalStage(context) {
    const input = createStereoGain(context);
    const output = createStereoGain(context);
    const splitter = context.createChannelSplitter(2);
    const merger = context.createChannelMerger(2);
    const gain = (value) => {
        const node = context.createGain();
        node.gain.value = value;
        return node;
    };
    const filter = (type, frequency) => {
        const node = context.createBiquadFilter();
        node.type = type;
        node.frequency.value = frequency;
        return node;
    };

    const mid = gain(1);
    const side = gain(1);
    const [midLeft, midRight, sideLeft, sideRight] = [0.5, 0.5, 0.5, -0.5].map(gain);
    input.connect(splitter);
    splitter.connect(midLeft, 0).connect(mid);
    splitter.connect(midRight, 1).connect(mid);
    splitter.connect(sideLeft, 0).connect(side);
    splitter.connect(sideRight, 1).connect(side);

    const full = gain(1);
    const withoutVoice = gain(0);
    mid.connect(full);
    mid.connect(filter('lowpass', VOICE_LOW_HZ)).connect(filter('lowpass', VOICE_LOW_HZ)).connect(withoutVoice);
    mid.connect(filter('highpass', VOICE_HIGH_HZ)).connect(filter('highpass', VOICE_HIGH_HZ)).connect(withoutVoice);

    const sideInverted = gain(-1);
    side.connect(sideInverted);
    for (const node of [full, withoutVoice]) {
        node.connect(merger, 0, 0);
        node.connect(merger, 0, 1);
    }
    side.connect(merger, 0, 0);
    sideInverted.connect(merger, 0, 1);
    merger.connect(output);

    return {
        input,
        output,
        set(amount) {
            setParam(context, full.gain, 1 - amount);
            setParam(context, withoutVoice.gain, amount);
        },
    };
}

/** Builds a decaying stereo noise tail, so no recorded impulse has to be downloaded. */
export function createImpulse(context, seconds = REVERB_SECONDS) {
    const length = Math.ceil(context.sampleRate * seconds);
    const impulse = context.createBuffer(2, length, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
        const samples = impulse.getChannelData(channel);
        let smoothed = 0;
        for (let i = 0; i < length; i++) {
            const position = i / length;
            // The tail loses treble as it fades, as it would in a room
            const damping = 0.35 + 0.6 * position;
            smoothed = smoothed * damping + (Math.random() * 2 - 1) * (1 - damping);
            samples[i] = smoothed * (1 - position) ** 3;
        }
    }
    return impulse;
}

function createReverbStage(context) {
    const input = createStereoGain(context);
    const output = createStereoGain(context);
    const dry = context.createGain();
    const wet = context.createGain();
    wet.gain.value = 0;
    const convolver = context.createConvolver();
    convolver.buffer = createImpulse(context);
    input.connect(dry).connect(output);
    input.connect(convolver).connect(wet).connect(output);
    return {
        input,
        output,
        set(amount) {
            setParam(context, dry.gain, 1 - amount * 0.45);
            setParam(context, wet.gain, amount);
        },
    };
}

function createBalanceStage(context) {
    const node = context.createStereoPanner();
    return { input: node, output: node, set: (value) => setParam(context, node.pan, value) };
}

async function createPitchStage(context) {
    const { default: createStretchNode } = await import('signalsmith-stretch');
    // A same-origin file passes the content security policy, which blocks the package's default blob URL
    createStretchNode.moduleUrl = stretchWorkletUrl;
    const node = await createStretchNode(context, {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'explicit',
    });
    return {
        input: node,
        output: node,
        set({ semitones, isNaturalVoice }) {
            void node.schedule({ active: true, semitones, formantCompensation: isNaturalVoice, formantSemitones: 0 });
        },
    };
}

/**
 * Pitch, vocal reduction, reverb, and balance. Only the stages in use join the audio graph, so sound is
 * untouched while every control is at its default. Speed is set on the media element instead.
 */
export class StudioEffects {
    constructor(context, { onStagesChange, onPitchError }) {
        this.context = context;
        this.onStagesChange = onStagesChange;
        this.onPitchError = onPitchError;
        this.values = null;
        this.stages = {};
        this.pitchStage = null;
    }

    update(values) {
        this.values = values;
        const semitones = values.pitch + values.cents / 100;
        const active = {};
        if (values.vocalReduction > 0) {
            active.vocal = this.vocalStage ??= createVocalStage(this.context);
            active.vocal.set(values.vocalReduction / 100);
        }
        if (semitones !== 0) {
            if (this.pitchStage) {
                active.pitch = this.pitchStage;
                active.pitch.set({ semitones, isNaturalVoice: values.naturalVoice });
            } else {
                void this.loadPitchStage();
            }
        }
        if (values.reverb > 0) {
            active.reverb = this.reverbStage ??= createReverbStage(this.context);
            active.reverb.set(values.reverb / 100);
        }
        if (values.balance !== 0) {
            active.balance = this.balanceStage ??= createBalanceStage(this.context);
            active.balance.set(values.balance / 100);
        }

        const hasChanged = Object.keys(active).join() !== Object.keys(this.stages).join();
        const previous = this.stages;
        this.stages = active;
        if (hasChanged) {
            for (const stage of Object.values(previous)) stage.output.disconnect();
            this.onStagesChange();
        }
    }

    loadPitchStage() {
        this.pitchLoading ??= createPitchStage(this.context)
            .then((stage) => {
                this.pitchStage = stage;
                this.update(this.values);
            })
            .catch((error) => {
                this.pitchLoading = null;
                console.error('Failed to load the pitch processor:', error);
                this.onPitchError();
            });
        return this.pitchLoading;
    }

    /** Joins the active stages to a source and returns the node that carries the result. */
    connect(source) {
        let last = source;
        for (const stage of Object.values(this.stages)) {
            stage.output.disconnect();
            last.connect(stage.input);
            last = stage.output;
        }
        return last;
    }
}
