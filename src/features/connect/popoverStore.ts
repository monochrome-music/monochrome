import { create } from 'zustand';

interface PopoverState {
    anchor: HTMLElement | null;
    toggle: (anchor: HTMLElement) => void;
    close: () => void;
}

export const useConnectPopover = create<PopoverState>()((set, get) => ({
    anchor: null,
    toggle: (anchor) => set({ anchor: get().anchor ? null : anchor }),
    close: () => set({ anchor: null }),
}));
