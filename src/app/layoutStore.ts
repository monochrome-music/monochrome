import { create } from 'zustand';

interface LayoutState {
    mobileNavOpen: boolean;
    sidePanel: string | null;
    setMobileNavOpen: (open: boolean) => void;
    openSidePanel: (view: string) => void;
    closeSidePanel: () => void;
    toggleSidePanel: (view: string) => void;
}

export const useLayout = create<LayoutState>()((set) => ({
    mobileNavOpen: false,
    sidePanel: null,
    setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
    openSidePanel: (view) => set({ sidePanel: view }),
    closeSidePanel: () => set({ sidePanel: null }),
    toggleSidePanel: (view) => set((state) => ({ sidePanel: state.sidePanel === view ? null : view })),
}));
