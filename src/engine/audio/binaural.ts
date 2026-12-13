import type { BinauralConfig } from '@/engine/storage/settings-schema';
import { createMultichannelStage, HRTF_PRESETS, type HrtfPreset } from './hrtf';
import { dbToGain, disconnect, gainNode, monoGain, ramp, type AudioStage } from './stage';

export const CROSSFEED_PRESETS = {
    low: { cutoff: 500, crossGainDb: -6, delayMs: 0.2 },
    medium: { cutoff: 700, crossGainDb: -4.5, delayMs: 0.3 },
    high: { cutoff: 1000, crossGainDb: -3, delayMs: 0.4 },
} as const;

type CrossfeedLevel = keyof typeof CROSSFEED_PRESETS;

export { HRTF_PRESETS };

type BinauralMode = 'stereo' | 'multichannel';

interface Tunable<T> extends AudioStage {
    set(value: T): void;
}

const crossfeedLevel = (level: string): CrossfeedLevel =>
    level in CROSSFEED_PRESETS ? (level as CrossfeedLevel) : 'medium';
const hrtfPreset = (preset: string): HrtfPreset => (preset in HRTF_PRESETS ? (preset as HrtfPreset) : 'studio');

const createCrossfeed = (ctx: BaseAudioContext, initial: CrossfeedLevel): Tunable<CrossfeedLevel> => {
    const splitter = ctx.createChannelSplitter(2);
    const merger = ctx.createChannelMerger(2);
    const output = ctx.createGain();
    const directL = monoGain(ctx);
    const directR = monoGain(ctx);
    const path = () => {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.Q.value = 0.707;
        filter.channelCount = 1;
        filter.channelCountMode = 'explicit';
        return { filter, delay: ctx.createDelay(0.01), gain: monoGain(ctx) };
    };
    const lr = path();
    const rl = path();
    const apply = (level: CrossfeedLevel, smooth: boolean) => {
        const preset = CROSSFEED_PRESETS[level];
        const cross = dbToGain(preset.crossGainDb);
        const direct = 1 - cross * 0.5;
        const set = (param: AudioParam, value: number) => (smooth ? ramp(param, value, ctx) : (param.value = value));
        for (const p of [lr, rl]) {
            set(p.filter.frequency, preset.cutoff);
            set(p.delay.delayTime, preset.delayMs / 1000);
            set(p.gain.gain, cross);
        }
        set(directL.gain, direct);
        set(directR.gain, direct);
    };
    apply(initial, false);
    return {
        attach(input) {
            input.connect(splitter);
            splitter.connect(directL, 0);
            splitter.connect(directR, 1);
            splitter.connect(lr.filter, 0);
            lr.filter.connect(lr.delay).connect(lr.gain);
            splitter.connect(rl.filter, 1);
            rl.filter.connect(rl.delay).connect(rl.gain);
            directL.connect(merger, 0, 0);
            rl.gain.connect(merger, 0, 0);
            directR.connect(merger, 0, 1);
            lr.gain.connect(merger, 0, 1);
            merger.connect(output);
            return output;
        },
        detach() {
            disconnect(splitter, merger, output, directL, directR, lr.filter, lr.delay, lr.gain);
            disconnect(rl.filter, rl.delay, rl.gain);
        },
        set: (level) => apply(level, true),
    };
};

const createWidener = (ctx: BaseAudioContext, initial: number): Tunable<number> => {
    const splitter = ctx.createChannelSplitter(2);
    const [midL, midR, sideL, sideR] = [0.5, 0.5, 0.5, -0.5].map((v) => monoGain(ctx, v)) as [
        GainNode,
        GainNode,
        GainNode,
        GainNode,
    ];
    const midMix = monoGain(ctx);
    const sideMix = monoGain(ctx);
    const midGain = ctx.createGain();
    const sideGain = ctx.createGain();
    const [midToL, sideToL, midToR, sideToR] = [1, 1, 1, -1].map((v) => gainNode(ctx, v)) as [
        GainNode,
        GainNode,
        GainNode,
        GainNode,
    ];
    const lMix = monoGain(ctx);
    const rMix = monoGain(ctx);
    const merger = ctx.createChannelMerger(2);
    const output = ctx.createGain();
    midGain.gain.value = 2 - initial;
    sideGain.gain.value = initial;
    return {
        attach(input) {
            input.connect(splitter);
            splitter.connect(midL, 0);
            splitter.connect(midR, 1);
            splitter.connect(sideL, 0);
            splitter.connect(sideR, 1);
            midL.connect(midMix);
            midR.connect(midMix);
            sideL.connect(sideMix);
            sideR.connect(sideMix);
            midMix.connect(midGain);
            sideMix.connect(sideGain);
            midGain.connect(midToL).connect(lMix);
            sideGain.connect(sideToL).connect(lMix);
            midGain.connect(midToR).connect(rMix);
            sideGain.connect(sideToR).connect(rMix);
            lMix.connect(merger, 0, 0);
            rMix.connect(merger, 0, 1);
            merger.connect(output);
            return output;
        },
        detach() {
            disconnect(splitter, midL, midR, sideL, sideR, midMix, sideMix, midGain, sideGain);
            disconnect(midToL, sideToL, midToR, sideToR, lMix, rMix, merger, output);
        },
        set(amount) {
            ramp(midGain.gain, 2 - amount, ctx);
            ramp(sideGain.gain, amount, ctx);
        },
    };
};

interface BinauralStatus {
    mode: BinauralMode;
    channels: number;
}

export class Binaural implements AudioStage {
    private crossfeed: Tunable<CrossfeedLevel> | null = null;
    private widener: Tunable<number> | null = null;
    private multichannel: { stage: AudioStage; preset: HrtfPreset; channels: number } | null = null;
    private config: BinauralConfig;
    private channels = 2;

    constructor(
        private readonly ctx: BaseAudioContext,
        config: BinauralConfig
    ) {
        this.config = { ...config };
    }

    get status(): BinauralStatus {
        return { mode: this.channels > 2 ? 'multichannel' : 'stereo', channels: this.channels };
    }

    configure(config: BinauralConfig): boolean {
        const previous = this.config;
        this.config = { ...config, wideningAmount: Math.max(0, Math.min(2, config.wideningAmount)) };
        this.crossfeed?.set(crossfeedLevel(this.config.crossfeedLevel));
        this.widener?.set(this.config.wideningAmount);
        return (
            previous.crossfeedEnabled !== this.config.crossfeedEnabled ||
            previous.wideningEnabled !== this.config.wideningEnabled ||
            (this.channels > 2 && previous.hrtfPreset !== this.config.hrtfPreset)
        );
    }

    setChannels(count: number): boolean {
        if (count === this.channels) return false;
        this.channels = count;
        return true;
    }

    attach(input: AudioNode): AudioNode {
        let last = input;
        if (this.channels > 2) {
            last = this.multichannelStage().attach(last);
        } else if (this.config.crossfeedEnabled) {
            this.crossfeed ??= createCrossfeed(this.ctx, crossfeedLevel(this.config.crossfeedLevel));
            last = this.crossfeed.attach(last);
        }
        if (this.config.wideningEnabled) {
            this.widener ??= createWidener(this.ctx, this.config.wideningAmount);
            last = this.widener.attach(last);
        }
        return last;
    }

    detach(): void {
        this.crossfeed?.detach();
        this.widener?.detach();
        this.multichannel?.stage.detach();
    }

    private multichannelStage(): AudioStage {
        const preset = hrtfPreset(this.config.hrtfPreset);
        const current = this.multichannel;
        if (current && current.preset === preset && current.channels === this.channels) return current.stage;
        current?.stage.detach();
        const stage = createMultichannelStage(this.ctx, this.channels, preset);
        this.multichannel = { stage, preset, channels: this.channels };
        return stage;
    }
}
