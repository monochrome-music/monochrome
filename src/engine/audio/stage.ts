export interface AudioStage {
    attach(input: AudioNode): AudioNode;
    detach(): void;
}

export const disconnect = (...nodes: (AudioNode | null | undefined)[]): void => {
    for (const node of nodes) {
        try {
            node?.disconnect();
        } catch {
            continue;
        }
    }
};

export const gainNode = (ctx: BaseAudioContext, value: number): GainNode => {
    const node = ctx.createGain();
    node.gain.value = value;
    return node;
};

export const monoGain = (ctx: BaseAudioContext, value = 1): GainNode => {
    const node = gainNode(ctx, value);
    node.channelCount = 1;
    node.channelCountMode = 'explicit';
    return node;
};

export const ramp = (param: AudioParam, value: number, ctx: BaseAudioContext, tau = 0.005): void => {
    param.setTargetAtTime(value, ctx.currentTime, tau);
};

export const dbToGain = (db: number): number => Math.pow(10, db / 20);
