import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { withViewTransition } from '@/ui';

interface NowPlayingState {
    open: boolean;
    showLyrics: boolean;
    uiHidden: boolean;
    setOpen: (open: boolean) => void;
    toggleLyrics: () => void;
    toggleUi: () => void;
}

export const useNowPlaying = create<NowPlayingState>()(
    persist(
        (set, get) => ({
            open: false,
            showLyrics: false,
            uiHidden: false,
            setOpen: (open) => {
                if (get().open === open) return;
                withViewTransition(() => set({ open, uiHidden: false }), open ? 'np-open' : 'np-close');
            },
            toggleUi: () => set((state) => ({ uiHidden: !state.uiHidden })),
            toggleLyrics: () =>
                withViewTransition(() => set((state) => ({ showLyrics: !state.showLyrics })), 'np-lyrics'),
        }),
        { name: 'mono-now-playing', partialize: (state) => ({ showLyrics: state.showLyrics }) }
    )
);
