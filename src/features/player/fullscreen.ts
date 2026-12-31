import { useEffect } from 'react';
import { create } from 'zustand';
import { desktopFullscreen, isDesktop } from '@/engine/desktop';
import { useNowPlaying } from './nowPlayingStore';

export const useFullscreen = create<{ on: boolean }>()(() => ({ on: false }));

export const fullscreenSupported = (): boolean => isDesktop() || document.fullscreenEnabled === true;

const setFullscreen = async (on: boolean): Promise<void> => {
    if ((await desktopFullscreen(on)) === null) {
        if (on) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        else if (document.fullscreenElement) await document.exitFullscreen();
    }
    useFullscreen.setState({ on });
};

// True when full screen was started for the whole app, so closing Now Playing keeps it.
let keepOnClose = false;

export const toggleFullscreen = (): void => {
    keepOnClose = false;
    void setFullscreen(!useFullscreen.getState().on).catch(() => undefined);
};

export const toggleAppFullscreen = (): void => {
    toggleFullscreen();
    keepOnClose = true;
};

export const useFullscreenWindow = (): void => {
    useEffect(() => {
        const onChange = () => useFullscreen.setState({ on: document.fullscreenElement !== null });
        const onResize = () => {
            if (!useFullscreen.getState().on) return;
            void desktopFullscreen().then((on) => on === false && useFullscreen.setState({ on }));
        };
        document.addEventListener('fullscreenchange', onChange);
        window.addEventListener('resize', onResize);
        return () => {
            document.removeEventListener('fullscreenchange', onChange);
            window.removeEventListener('resize', onResize);
            if (!useNowPlaying.getState().open && !keepOnClose && useFullscreen.getState().on)
                void setFullscreen(false).catch(() => undefined);
        };
    }, []);
};

if (isDesktop()) {
    window.addEventListener('keydown', (event) => {
        if (event.key !== 'F11' || event.repeat) return;
        event.preventDefault();
        toggleAppFullscreen();
    });
}

document.addEventListener('fullscreenchange', () => {
    useFullscreen.setState({ on: document.fullscreenElement !== null });
});
