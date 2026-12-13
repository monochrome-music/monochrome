import { useEffect } from 'react';
import { usePlayer } from '@/stores/player';
import { useSetting } from '@/stores/settings';
import { createAmLyrics, loadAmLyrics } from './amLyrics';
import { installLyricsFetchMemo } from './fetchMemo';

let holder: HTMLDivElement | null = null;

const getHolder = (): HTMLDivElement => {
    if (holder) return holder;
    holder = document.createElement('div');
    holder.setAttribute('aria-hidden', 'true');
    holder.inert = true;
    Object.assign(holder.style, {
        position: 'fixed',
        width: '0',
        height: '0',
        overflow: 'hidden',
        visibility: 'hidden',
        pointerEvents: 'none',
    });
    document.body.appendChild(holder);
    return holder;
};

export function useLyricsPrefetch() {
    const track = usePlayer((state) => state.track);
    const noBlur = useSetting('disableBlur');

    useEffect(() => {
        if (!track) return;
        installLyricsFetchMemo();
        let dispose: (() => void) | null = null;
        let cancelled = false;
        void loadAmLyrics().then(() => {
            if (cancelled) return;
            const lyrics = createAmLyrics(track, { large: false, noBlur, romaji: false });
            const target = getHolder();
            target.replaceChildren(lyrics.element);
            dispose = () => {
                lyrics.dispose();
                lyrics.element.remove();
            };
        });
        return () => {
            cancelled = true;
            dispose?.();
        };
    }, [track, noBlur]);
}
