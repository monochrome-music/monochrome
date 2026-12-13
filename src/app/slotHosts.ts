import { useSyncExternalStore } from 'react';

export type SlotName = 'player' | 'panel' | 'account';

const hosts: Record<SlotName, HTMLElement | null> = { player: null, panel: null, account: null };
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const registerHost = (name: SlotName) => (element: HTMLElement | null) => {
    if (hosts[name] === element) return;
    hosts[name] = element;
    listeners.forEach((listener) => listener());
};

export function useSlotHost(name: SlotName) {
    return useSyncExternalStore(subscribe, () => hosts[name]);
}
