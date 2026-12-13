import type { VISUALIZER_PRESET_KEYS } from '@/engine/storage/settings-schema';

export type VisualizerPresetKey = (typeof VISUALIZER_PRESET_KEYS)[number];

type VisualizerMode = 'solid' | 'blended';

interface BeatStats {
    readonly kick: number;
    readonly intensity: number;
    readonly sensitivity: number;
}

export interface VisualizerFrame {
    readonly frequency: Uint8Array;
    readonly stats: BeatStats;
    readonly primaryColor: string;
    readonly mode: VisualizerMode;
    readonly isDark: boolean;
    readonly width: number;
    readonly height: number;
    readonly now: number;
}

interface PresetCycler {
    next(): void;
    prev(): void;
    select(name: string): void;
}

export interface VisualizerPreset {
    readonly blendsOver?: boolean;
    readonly cycler?: PresetCycler;
    mount(canvas: HTMLCanvasElement, analyser: AnalyserNode): void | Promise<void>;
    frame(frame: VisualizerFrame): void;
    resize(width: number, height: number): void;
    setCover?(url: string | null): void;
    destroy(): void;
}
