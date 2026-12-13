import { create } from 'zustand';

interface PaletteState {
    open: boolean;
    settingsMode: boolean;
    shortcutsOpen: boolean;
    setOpen: (open: boolean) => void;
    toggle: () => void;
    enterSettingsMode: () => void;
    setShortcutsOpen: (open: boolean) => void;
}

export const usePalette = create<PaletteState>()((set) => ({
    open: false,
    settingsMode: false,
    shortcutsOpen: false,
    setOpen: (open) => set(open ? { open } : { open, settingsMode: false }),
    toggle: () => set((state) => (state.open ? { open: false, settingsMode: false } : { open: true })),
    enterSettingsMode: () => set({ settingsMode: true }),
    setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
}));
