import { useSyncExternalStore } from 'react';
import { audioGraph } from '@/engine/audio/graph';
import { VISUALIZER_PRESETS, type VisualizerHandle, type VisualizerPresetKey } from '@/engine/visualizers';
import { i18n } from '@/i18n';
import type { MessageKey } from '@/i18n/keys';
import { getSettingValue, setSettingValue } from '@/stores/settings';
import { confirm, toast } from '@/ui';

const PRESET_LABELS: Record<VisualizerPresetKey, MessageKey> = {
    lcd: 'player.visualizer.presets.lcd',
    particles: 'player.visualizer.presets.particles',
    'unknown-pleasures': 'player.visualizer.presets.unknownPleasures',
    butterchurn: 'player.visualizer.presets.butterchurn',
    kawarp: 'player.visualizer.presets.kawarp',
};

export const visualizerPresetLabel = (key: VisualizerPresetKey): string => i18n.t(PRESET_LABELS[key]);

let handle: VisualizerHandle | null = null;
let pendingConsent: Promise<boolean> | null = null;

export const registerVisualizer = (next: VisualizerHandle | null): void => {
    handle = next;
};

const currentPreset = (): VisualizerPresetKey => getSettingValue('visualizerPreset');

export const selectVisualizerPreset = (key: VisualizerPresetKey): void => setSettingValue('visualizerPreset', key);

const stepPreset = (delta: number) => {
    const index = VISUALIZER_PRESETS.findIndex((preset) => preset.key === currentPreset());
    const next = VISUALIZER_PRESETS.at((index + delta) % VISUALIZER_PRESETS.length);
    if (!next) return;
    selectVisualizerPreset(next.key);
    toast(visualizerPresetLabel(next.key));
};

export const visualizerNext = (): void => {
    if (handle && currentPreset() === 'butterchurn') handle.nextButterchurnPreset();
    else stepPreset(1);
};

export const visualizerPrev = (): void => {
    if (handle && currentPreset() === 'butterchurn') handle.prevButterchurnPreset();
    else stepPreset(-1);
};

export const selectButterchurnPreset = (name: string): void => handle?.selectButterchurnPreset(name);

export const toggleVisualizerCycle = (): void => {
    const enabled = !getSettingValue('butterchurnCycle');
    setSettingValue('butterchurnCycle', enabled);
    toast(enabled ? i18n.t('player.visualizer.autoCycleOn') : i18n.t('player.visualizer.autoCycleOff'));
};

const askConsent = async (): Promise<boolean> => {
    const accepted = await confirm({
        title: i18n.t('player.visualizer.warning.title'),
        description: i18n.t('player.visualizer.warning.description'),
        confirmLabel: i18n.t('player.visualizer.warning.confirm'),
    });
    if (accepted) setSettingValue('epilepsyWarningDismissed', true);
    else setSettingValue('visualizer', false);
    pendingConsent = null;
    return accepted;
};

export const ensureVisualizerConsent = (): Promise<boolean> => {
    if (getSettingValue('epilepsyWarningDismissed')) return Promise.resolve(true);
    pendingConsent ??= askConsent();
    return pendingConsent;
};

export const setVisualizerEnabled = async (enabled: boolean): Promise<void> => {
    if (enabled && !(await ensureVisualizerConsent())) return;
    setSettingValue('visualizer', enabled);
};

const subscribeAnalyser = (listener: () => void) => audioGraph.onGraphChange(listener);

export const requestAnalyser = (): (() => void) => audioGraph.request();

export const useAnalyser = (): AnalyserNode | null =>
    useSyncExternalStore(subscribeAnalyser, () => audioGraph.analyserNode);
