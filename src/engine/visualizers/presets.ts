import { i18n } from '@/i18n';
import type { MessageKey } from '@/i18n/keys';
import type { VisualizerPreset, VisualizerPresetKey } from './types';

export const VISUALIZER_PRESETS: readonly { readonly key: VisualizerPresetKey; readonly label: string }[] = [
    { key: 'lcd', label: 'LCD Pixels' },
    { key: 'particles', label: 'Particles' },
    { key: 'unknown-pleasures', label: 'Unknown Pleasures' },
    { key: 'butterchurn', label: 'Butterchurn (Milkdrop)' },
    { key: 'kawarp', label: 'Kawarp' },
];

const PRESET_LABEL_KEYS: Partial<Record<VisualizerPresetKey, MessageKey>> = {
    lcd: 'engine.visualizers.lcd',
    particles: 'engine.visualizers.particles',
};

export const visualizerPresetLabel = (preset: (typeof VISUALIZER_PRESETS)[number]): string => {
    const key = PRESET_LABEL_KEYS[preset.key];
    return key ? i18n.t(key) : preset.label;
};

const LOADERS: Record<VisualizerPresetKey, () => Promise<VisualizerPreset>> = {
    lcd: async () => (await import('./lcd/lcd')).createLcdPreset(),
    particles: async () => (await import('./particles')).createParticlesPreset(),
    'unknown-pleasures': async () => (await import('./unknown-pleasures/preset')).createUnknownPleasuresPreset(),
    butterchurn: async () => (await import('./butterchurn/preset')).createButterchurnPreset(),
    kawarp: async () => (await import('./kawarp')).createKawarpPreset(),
};

export const loadVisualizerPreset = (key: VisualizerPresetKey): Promise<VisualizerPreset> => LOADERS[key]();
