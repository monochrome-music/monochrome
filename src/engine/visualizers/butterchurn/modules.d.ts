declare module 'butterchurn' {
    interface ButterchurnVisualizer {
        connectAudio(node: AudioNode): void;
        disconnectAudio(node: AudioNode): void;
        loadPreset(preset: object, blendTime?: number): void;
        setRendererSize(width: number, height: number): void;
        render(): void;
    }

    interface ButterchurnOptions {
        width: number;
        height: number;
        pixelRatio: number;
        textureRatio: number;
    }

    const butterchurn: {
        createVisualizer(
            context: BaseAudioContext,
            canvas: HTMLCanvasElement,
            options: ButterchurnOptions
        ): ButterchurnVisualizer;
    };
    export type { ButterchurnVisualizer };
    export default butterchurn;
}

declare module 'butterchurn-presets/lib/*.min.js' {
    const presets: { getPresets(): Record<string, object> };
    export default presets;
}
