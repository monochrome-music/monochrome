import { useSyncExternalStore } from 'react';
import { audioGraph } from '@/engine/audio/graph';
import type { EqSnapshot } from '@/engine/audio/eq-storage';
import type { GraphicEqSnapshot } from '@/engine/audio/graphic-eq';
import type { Settings } from '@/engine/storage/settings-schema';

export const equalizer = audioGraph.equalizer;
export const graphicEq = audioGraph.graphicEq;

export type EqMode = Settings['eqActiveMode'];

const subscribeEq = (listener: () => void) => equalizer.subscribe(listener);
const subscribeGraphic = (listener: () => void) => graphicEq.subscribe(listener);

export const useEqualizer = (): EqSnapshot => useSyncExternalStore(subscribeEq, () => equalizer.snapshot);

export const useGraphicEq = (): GraphicEqSnapshot => useSyncExternalStore(subscribeGraphic, () => graphicEq.snapshot);

export const applyEqMode = (mode: EqMode, enabled: boolean): void => {
    if (mode === 'legacy') {
        equalizer.setEnabled(false);
        graphicEq.setEnabled(enabled);
        return;
    }
    graphicEq.setEnabled(false);
    equalizer.setEnabled(enabled);
};
