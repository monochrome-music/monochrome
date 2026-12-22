import { useEffect } from 'react';
import { create } from 'zustand';
import { desktopFullscreen, isDesktop } from '@/engine/desktop';

export const useFullscreen = create<{ on: boolean }>()(() => ({ on: false }));

export const fullscreenSupported = (): boolean => isDesktop() || document.fullscreenEnabled === true;

const setFullscreen = async (on: boolean): Promise<void> => {
    if ((await desktopFullscreen(on)) === null) {
        if (on) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        else if (document.fullscreenElement) await document.exitFullscreen();
    }
    useFullscreen.setState({ on });
};

export const toggleFullscreen = (): void => {
    void setFullscreen(!useFullscreen.getState().on).catch(() => undefined);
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
            if (useFullscreen.getState().on) void setFullscreen(false).catch(() => undefined);
        };
    }, []);
};
