import { useEffect } from 'react';
import type { Track } from '@/engine/types';
import { getTrackArtists } from '@/lib/track';

export function useTabTitle(track: Track | null) {
    const text = track ? `${track.title} • ${getTrackArtists(track)}` : null;
    useEffect(() => {
        if (!text) return;
        const element = document.createElement('title');
        element.textContent = text;
        const head = document.head;
        const pin = () => {
            if (head.querySelector('title') !== element) head.prepend(element);
        };
        pin();
        const observer = new MutationObserver(pin);
        observer.observe(head, { childList: true });
        return () => {
            observer.disconnect();
            element.remove();
        };
    }, [text]);
}
