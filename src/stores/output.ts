import { useSyncExternalStore } from 'react';
import { nativeOutput, type OutputStatus } from '@/engine/playback/native';

const subscribe = (onChange: () => void): (() => void) => nativeOutput.subscribe(onChange);
const snapshot = (): OutputStatus => nativeOutput.getStatus();

export const useOutputStatus = (): OutputStatus => useSyncExternalStore(subscribe, snapshot, snapshot);

export const useExclusiveLock = (): boolean => {
    const status = useOutputStatus();
    return status.enabled && !status.web;
};
