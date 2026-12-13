import { useCallback, useEffect } from 'react';
import { useNowPlaying } from './nowPlayingStore';

const HASH = '#fullscreen';
let mounted = 0;
let pushed = false;

const hasHash = () => window.location.hash === HASH;

const stripHash = () =>
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);

const leave = () => {
    if (!hasHash()) return false;
    if (pushed) {
        pushed = false;
        window.history.back();
        return true;
    }
    stripHash();
    return false;
};

export function useFullscreenHistory(): () => void {
    useEffect(() => {
        mounted++;
        if (!hasHash()) {
            window.history.pushState(window.history.state, '', HASH);
            pushed = true;
        }
        const onPopState = () => {
            if (hasHash()) return;
            pushed = false;
            useNowPlaying.getState().setOpen(false);
        };
        window.addEventListener('popstate', onPopState);
        return () => {
            mounted--;
            window.removeEventListener('popstate', onPopState);
            setTimeout(() => {
                if (!mounted) leave();
            });
        };
    }, []);

    return useCallback(() => {
        if (!leave()) useNowPlaying.getState().setOpen(false);
    }, []);
}
