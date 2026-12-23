import { useEffect, useState } from 'react';
import { type AmLyricsElement, withShadowRoot } from './amLyrics';

export interface LyricsSource {
    name: string;
    busy: boolean;
}

export const readLyricsSource = (element: AmLyricsElement): LyricsSource | null => {
    if (element.isLoading || !element.lyrics?.length || !element.lyricsSource) return null;
    if ((element.availableSources?.length ?? 0) < 2 && element.hasFetchedAllProviders) return null;
    return { name: element.lyricsSource, busy: element.sourceSwitchPending };
};

export const useLyricsSource = (element: AmLyricsElement | null): LyricsSource | null => {
    const [source, setSource] = useState<LyricsSource | null>(null);
    useEffect(() => {
        if (!element) return;
        let observer: MutationObserver | null = null;
        const read = () => {
            const next = readLyricsSource(element);
            setSource((last) => (last?.name === next?.name && last?.busy === next?.busy ? last : next));
        };
        const stop = withShadowRoot(element, (root) => {
            observer = new MutationObserver(read);
            observer.observe(root, { childList: true, subtree: true, characterData: true });
            read();
        });
        return () => {
            stop();
            observer?.disconnect();
            setSource(null);
        };
    }, [element]);
    return source;
};
