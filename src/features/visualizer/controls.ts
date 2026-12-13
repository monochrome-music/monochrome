import { useSyncExternalStore } from 'react';
import { audioGraph } from '@/engine/audio/graph';
import { VISUALIZER_PRESETS, type VisualizerHandle, type VisualizerPresetKey } from '@/engine/visualizers';
import { getSettingValue, setSettingValue } from '@/stores/settings';
import { confirm, toast } from '@/ui';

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
    toast(next.label);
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
    toast(enabled ? 'Preset auto-cycle on' : 'Preset auto-cycle off');
};

const askConsent = async (): Promise<boolean> => {
    const accepted = await confirm({
        title: 'Photosensitivity warning',
        description:
            'The visualizer contains flashing lights and rapidly moving patterns that may trigger seizures for people with photosensitive epilepsy. Viewer discretion is advised.',
        confirmLabel: "Proceed & don't show again",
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

export const useAnalyser = (): AnalyserNode | null =>
    useSyncExternalStore(subscribeAnalyser, () => audioGraph.analyserNode);
