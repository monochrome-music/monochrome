import type { VisualizerPreset, VisualizerPresetKey } from './types';

export const VISUALIZER_PRESETS: readonly { readonly key: VisualizerPresetKey; readonly label: string }[] = [
    { key: 'lcd', label: 'LCD Pixels' },
    { key: 'particles', label: 'Particles' },
    { key: 'unknown-pleasures', label: 'Unknown Pleasures' },
    { key: 'butterchurn', label: 'Butterchurn (Milkdrop)' },
    { key: 'kawarp', label: 'Kawarp' },
];

const LOADERS: Record<VisualizerPresetKey, () => Promise<VisualizerPreset>> = {
    lcd: async () => (await import('./lcd/lcd')).createLcdPreset(),
    particles: async () => (await import('./particles')).createParticlesPreset(),
    'unknown-pleasures': async () => (await import('./unknown-pleasures/preset')).createUnknownPleasuresPreset(),
    butterchurn: async () => (await import('./butterchurn/preset')).createButterchurnPreset(),
    kawarp: async () => (await import('./kawarp')).createKawarpPreset(),
};

export const loadVisualizerPreset = (key: VisualizerPresetKey): Promise<VisualizerPreset> => LOADERS[key]();
