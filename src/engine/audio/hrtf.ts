import { disconnect, monoGain, type AudioStage } from './stage';

const HEAD_RADIUS = 0.0875;
const SPEED_OF_SOUND = 343;
const IR_LENGTH = 256;

export const HRTF_PRESETS = {
    intimate: { label: 'Intimate', angleScale: 0.73 },
    studio: { label: 'Studio', angleScale: 1.0 },
    wide: { label: 'Wide', angleScale: 1.5 },
} as const;

export type HrtfPreset = keyof typeof HRTF_PRESETS;

const CHANNELS = [
    { azimuth: -30, lfe: false },
    { azimuth: 30, lfe: false },
    { azimuth: 0, lfe: false },
    { azimuth: 0, lfe: true },
    { azimuth: -110, lfe: false },
    { azimuth: 110, lfe: false },
] as const;

const itd = (azimuth: number): number => {
    const a = Math.abs(azimuth);
    const angle = a <= Math.PI / 2 ? a : Math.PI - a;
    return (HEAD_RADIUS / SPEED_OF_SOUND) * (angle + Math.sin(a));
};

const headShadow = (freq: number, azimuth: number): number => {
    const a = Math.abs(azimuth);
    if (a < 0.01) return 1;
    const ka = (2 * Math.PI * freq * HEAD_RADIUS) / SPEED_OF_SOUND;
    return Math.max(0.05, 1 / (1 + 0.5 * ka * Math.sin(a)));
};

const synthesize = (data: Float32Array, rate: number, delay: number, gainAt: (freq: number) => number): void => {
    const half = IR_LENGTH / 2;
    for (let i = 0; i < IR_LENGTH; i++) {
        const t = i / rate;
        let sum = 0;
        for (let k = 1; k <= half; k++) {
            const freq = (k * rate) / IR_LENGTH;
            sum += (gainAt(freq) / half) * Math.cos(2 * Math.PI * freq * (t - delay / rate));
        }
        data[i] = sum;
    }
};

const generateHrtf = (ctx: BaseAudioContext, azimuthDeg: number, elevationDeg = 0): AudioBuffer => {
    const rate = ctx.sampleRate;
    const buffer = ctx.createBuffer(2, IR_LENGTH, rate);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    const azimuth = (azimuthDeg * Math.PI) / 180;
    const absAz = Math.abs(azimuth);
    const [ipsi, contra] = azimuthDeg > 0 ? [right, left] : [left, right];
    const elevation = (elevationDeg * Math.PI) / 180;
    const notchFreq = 8000 + elevationDeg * 50;
    const notchDepth = 0.15 * Math.abs(Math.sin(elevation + 0.3));
    synthesize(ipsi, rate, 0, (freq) => {
        const boost = absAz > 0.5 && freq > 2000 ? 1 + 0.15 * Math.min(1, (freq - 2000) / 8000) * Math.sin(absAz) : 1;
        return boost * (1 - notchDepth * Math.exp(-Math.pow((freq - notchFreq) / 2000, 2)));
    });
    synthesize(contra, rate, Math.abs(Math.round(itd(azimuth) * rate)), (freq) => headShadow(freq, azimuth));
    let peak = 0;
    for (let i = 0; i < IR_LENGTH; i++) peak = Math.max(peak, Math.abs(left[i] ?? 0), Math.abs(right[i] ?? 0));
    if (peak > 0) {
        for (let i = 0; i < IR_LENGTH; i++) {
            left[i] = (left[i] ?? 0) * (0.9 / peak);
            right[i] = (right[i] ?? 0) * (0.9 / peak);
        }
    }
    return buffer;
};

const channelBuffer = (ctx: BaseAudioContext, stereo: AudioBuffer, channel: number): AudioBuffer => {
    const mono = ctx.createBuffer(1, stereo.length, ctx.sampleRate);
    mono.copyToChannel(stereo.getChannelData(channel), 0);
    return mono;
};

const convolver = (ctx: BaseAudioContext, buffer: AudioBuffer): ConvolverNode => {
    const node = ctx.createConvolver();
    node.normalize = false;
    node.buffer = buffer;
    node.channelCount = 1;
    node.channelCountMode = 'explicit';
    return node;
};

export const createMultichannelStage = (
    ctx: BaseAudioContext,
    channelCount: number,
    preset: HrtfPreset
): AudioStage => {
    const count = Math.min(channelCount, CHANNELS.length);
    const input = ctx.createGain();
    input.channelCount = channelCount;
    input.channelCountMode = 'max';
    input.channelInterpretation = 'discrete';
    const splitter = ctx.createChannelSplitter(count);
    const merger = ctx.createChannelMerger(2);
    const output = ctx.createGain();
    const lfe = monoGain(ctx, 0.5);
    const scale = HRTF_PRESETS[preset].angleScale;
    const ears = CHANNELS.slice(0, count).map((channel) => {
        if (channel.lfe) return null;
        const stereo = generateHrtf(ctx, channel.azimuth * scale);
        return [convolver(ctx, channelBuffer(ctx, stereo, 0)), convolver(ctx, channelBuffer(ctx, stereo, 1))] as const;
    });
    return {
        attach(source) {
            source.connect(input);
            input.connect(splitter);
            ears.forEach((pair, i) => {
                if (!pair) {
                    splitter.connect(lfe, i);
                    lfe.connect(merger, 0, 0);
                    lfe.connect(merger, 0, 1);
                    return;
                }
                splitter.connect(pair[0], i);
                splitter.connect(pair[1], i);
                pair[0].connect(merger, 0, 0);
                pair[1].connect(merger, 0, 1);
            });
            merger.connect(output);
            return output;
        },
        detach() {
            disconnect(input, splitter, merger, output, lfe, ...ears.flatMap((pair) => pair ?? []));
        },
    };
};
