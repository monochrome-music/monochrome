import { disconnect, gainNode, monoGain, type AudioStage } from './stage';

export const chainFilters = (input: AudioNode, filters: readonly BiquadFilterNode[], output: AudioNode): void => {
    let last = input;
    for (const filter of filters) {
        last.connect(filter);
        last = filter;
    }
    last.connect(output);
};

export const createMidSideStage = (
    ctx: BaseAudioContext,
    mid: readonly BiquadFilterNode[],
    side: readonly BiquadFilterNode[]
): AudioStage => {
    const splitter = ctx.createChannelSplitter(2);
    const [encMidL, encMidR, encSideL, encSideR] = [0.5, 0.5, 0.5, -0.5].map((v) => gainNode(ctx, v)) as [
        GainNode,
        GainNode,
        GainNode,
        GainNode,
    ];
    const midIn = monoGain(ctx);
    const sideIn = monoGain(ctx);
    const midOut = ctx.createGain();
    const sideOut = ctx.createGain();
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
    return {
        attach(input) {
            input.connect(splitter);
            splitter.connect(encMidL, 0);
            splitter.connect(encMidR, 1);
            encMidL.connect(midIn);
            encMidR.connect(midIn);
            splitter.connect(encSideL, 0);
            splitter.connect(encSideR, 1);
            encSideL.connect(sideIn);
            encSideR.connect(sideIn);
            chainFilters(midIn, mid, midOut);
            chainFilters(sideIn, side, sideOut);
            midOut.connect(midToL).connect(lMix);
            sideOut.connect(sideToL).connect(lMix);
            midOut.connect(midToR).connect(rMix);
            sideOut.connect(sideToR).connect(rMix);
            lMix.connect(merger, 0, 0);
            rMix.connect(merger, 0, 1);
            merger.connect(output);
            return output;
        },
        detach() {
            disconnect(splitter, encMidL, encMidR, encSideL, encSideR, midIn, sideIn, midOut, sideOut);
            disconnect(midToL, sideToL, midToR, sideToR, lMix, rMix, merger, output, ...mid, ...side);
        },
    };
};
