import type { ButterchurnVisualizer } from 'butterchurn';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { VisualizerPreset } from '../types';
import { loseContext } from '../webgl';
import { watchSetting } from '../watch-setting';
import { loadButterchurnLibrary, type ButterchurnLibrary } from './library';
import { createPresetPlaylist, type PresetPlaylist } from './playlist';

const BLEND_SECONDS = 2.7;
const CONTEXT_OPTIONS: WebGLContextAttributes = { alpha: true, antialias: true, preserveDrawingBuffer: true };

export const createButterchurnPreset = (): VisualizerPreset => {
    const cycle = watchSetting(SETTINGS.butterchurnCycle);
    const cycleSeconds = watchSetting(SETTINGS.butterchurnCycleDuration);
    const randomize = watchSetting(SETTINGS.butterchurnRandomize);

    let visualizer: ButterchurnVisualizer | null = null;
    let gl: WebGLRenderingContext | null = null;
    let analyser: AnalyserNode | null = null;
    let library: ButterchurnLibrary | null = null;
    let playlist: PresetPlaylist | null = null;
    let lastChange = 0;
    let disposed = false;

    const tryLoad = (index: number): boolean => {
        const name = library?.names[index];
        const preset = name ? library?.presets[name] : undefined;
        if (!visualizer || !preset) return false;
        try {
            visualizer.loadPreset(preset, BLEND_SECONDS);
            return true;
        } catch {
            return false;
        }
    };

    const step = (direction: 1 | -1): void => {
        if (!playlist || !library) return;
        lastChange = performance.now();
        const attempts = direction === 1 ? library.names.length : 1;
        for (let i = 0; i < attempts; i++) {
            if (tryLoad(playlist.step(direction))) return;
        }
    };

    return {
        blendsOver: true,
        cycler: {
            next: () => step(1),
            prev: () => step(-1),
            select(name) {
                const index = library?.names.indexOf(name) ?? -1;
                if (index === -1 || !tryLoad(index)) return;
                playlist?.select(index);
            },
        },
        async mount(canvas, node) {
            const [{ default: butterchurn }, loaded] = await Promise.all([
                import('butterchurn'),
                loadButterchurnLibrary(),
            ]);
            if (disposed) return;
            gl = canvas.getContext('webgl2', CONTEXT_OPTIONS) ?? canvas.getContext('webgl', CONTEXT_OPTIONS);
            if (!gl) throw new Error('WebGL unavailable');
            visualizer = butterchurn.createVisualizer(node.context, canvas, {
                width: canvas.width,
                height: canvas.height,
                pixelRatio: window.devicePixelRatio || 1,
                textureRatio: 1,
            });
            analyser = node;
            visualizer.connectAudio(node);
            library = loaded;
            if (loaded.names.length > 0) playlist = createPresetPlaylist(loaded.names.length, () => randomize.value);
            step(1);
        },
        frame({ now }) {
            if (!visualizer) return;
            const duration = cycleSeconds.value * 1000;
            if (cycle.value && duration > 0 && now - lastChange > duration) step(1);
            visualizer.render();
        },
        resize(width, height) {
            visualizer?.setRendererSize(width, height);
        },
        destroy() {
            disposed = true;
            cycle.dispose();
            cycleSeconds.dispose();
            randomize.dispose();
            if (visualizer && analyser) visualizer.disconnectAudio(analyser);
            if (gl) loseContext(gl);
            visualizer = null;
            analyser = null;
            gl = null;
        },
    };
};
