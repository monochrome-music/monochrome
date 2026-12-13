import { getSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import { createBeatState, updateBeat } from './beat';
import { loadVisualizerPreset } from './presets';
import type { VisualizerPreset, VisualizerPresetKey } from './types';
import { watchSetting } from './watch-setting';

interface VisualizerOptions {
    readonly preset?: VisualizerPresetKey;
    readonly getVolume?: () => number;
    readonly onActiveChange?: (active: boolean) => void;
}

export interface VisualizerHandle {
    setPreset(key: VisualizerPresetKey): void;
    setCover(url: string | null): void;
    resize(width: number, height: number): void;
    nextButterchurnPreset(): void;
    prevButterchurnPreset(): void;
    selectButterchurnPreset(name: string): void;
    destroy(): void;
}

interface ActivePreset {
    readonly preset: VisualizerPreset;
    readonly canvas: HTMLCanvasElement;
    ready: boolean;
}

const storedPreset = (): VisualizerPresetKey => getSetting(SETTINGS.visualizerPreset);

const readPrimaryColor = (): string =>
    getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim() || '#ffffff';

const applyBlend = (canvas: HTMLCanvasElement, blended: boolean): void => {
    canvas.style.opacity = blended ? '0.85' : '1';
    canvas.style.mixBlendMode = blended ? 'screen' : 'normal';
};

export const createVisualizer = (
    container: HTMLElement,
    analyser: AnalyserNode,
    options: VisualizerOptions = {}
): VisualizerHandle => {
    const getVolume = options.getVolume ?? (() => 1);
    const sensitivity = watchSetting(SETTINGS.visualizerSensitivity);
    const smartIntensity = watchSetting(SETTINGS.visualizerSmartIntensity);
    const mode = watchSetting(SETTINGS.visualizerMode);
    const beat = createBeatState();
    const frequency = new Uint8Array(analyser.frequencyBinCount);
    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;
    let cover: string | null = null;
    let active: ActivePreset | null = null;
    let blended: boolean | null = null;
    let requested: VisualizerPresetKey | null = null;
    let generation = 0;
    let frameId = 0;
    let destroyed = false;

    const tick = (now: number): void => {
        frameId = requestAnimationFrame(tick);
        analyser.getByteFrequencyData(frequency);
        updateBeat(beat, {
            frequency,
            binSize: analyser.context.sampleRate / analyser.fftSize,
            volume: getVolume(),
            now,
            smartIntensity: smartIntensity.value,
            sensitivity: sensitivity.value,
        });
        if (!active?.ready) return;
        const currentMode = mode.value === 'blended' ? 'blended' : 'solid';
        const nextBlended = currentMode === 'blended' && active.preset.blendsOver === true;
        if (nextBlended !== blended) {
            blended = nextBlended;
            applyBlend(active.canvas, nextBlended);
        }
        active.preset.frame({
            frequency,
            stats: beat,
            primaryColor: readPrimaryColor(),
            mode: currentMode,
            isDark: document.documentElement.dataset.theme !== 'white',
            width,
            height,
            now,
        });
    };

    const startLoop = (): void => {
        if (!frameId && !destroyed && document.visibilityState === 'visible') frameId = requestAnimationFrame(tick);
    };

    const stopLoop = (): void => {
        cancelAnimationFrame(frameId);
        frameId = 0;
    };

    const onVisibilityChange = (): void => {
        if (document.visibilityState === 'hidden') stopLoop();
        else startLoop();
    };

    const unmountActive = (): void => {
        if (!active) return;
        active.preset.destroy();
        active.canvas.remove();
        active = null;
        blended = null;
    };

    const mountPreset = async (key: VisualizerPresetKey, token: number): Promise<void> => {
        const preset = await loadVisualizerPreset(key);
        if (token !== generation) return;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        container.appendChild(canvas);
        const entry: ActivePreset = { preset, canvas, ready: false };
        active = entry;
        preset.setCover?.(cover);
        await preset.mount(canvas, analyser);
        if (active !== entry) return;
        preset.resize(width, height);
        entry.ready = true;
        options.onActiveChange?.(true);
    };

    const setPreset = (key: VisualizerPresetKey): void => {
        if (destroyed || key === requested) return;
        requested = key;
        const token = ++generation;
        unmountActive();
        mountPreset(key, token).catch(() => {
            if (token !== generation) return;
            requested = null;
            unmountActive();
            options.onActiveChange?.(false);
        });
    };

    const butterchurn = () => (active?.ready ? active.preset.cycler : undefined);

    document.addEventListener('visibilitychange', onVisibilityChange);
    setPreset(options.preset ?? storedPreset());
    startLoop();

    return {
        setPreset,
        setCover(url) {
            cover = url;
            active?.preset.setCover?.(url);
        },
        resize(nextWidth, nextHeight) {
            width = nextWidth;
            height = nextHeight;
            if (!active) return;
            if (active.canvas.width !== width) active.canvas.width = width;
            if (active.canvas.height !== height) active.canvas.height = height;
            if (active.ready) active.preset.resize(width, height);
        },
        nextButterchurnPreset: () => butterchurn()?.next(),
        prevButterchurnPreset: () => butterchurn()?.prev(),
        selectButterchurnPreset: (name) => butterchurn()?.select(name),
        destroy() {
            destroyed = true;
            generation++;
            stopLoop();
            document.removeEventListener('visibilitychange', onVisibilityChange);
            unmountActive();
            sensitivity.dispose();
            smartIntensity.dispose();
            mode.dispose();
        },
    };
};
