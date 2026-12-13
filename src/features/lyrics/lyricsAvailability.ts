import { type AmLyricsElement, withShadowRoot } from './amLyrics';

const EMPTY_DELAY_MS = 450;

export const watchLyricsAvailability = (
    element: AmLyricsElement,
    onChange: (available: boolean) => void
): (() => void) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let observer: MutationObserver | null = null;
    const check = () => {
        clearTimeout(timer);
        if (element.isLoading) return;
        if (element.lyrics?.length) onChange(true);
        else timer = setTimeout(() => onChange(false), EMPTY_DELAY_MS);
    };
    const stop = withShadowRoot(element, (root) => {
        observer = new MutationObserver(check);
        observer.observe(root, { childList: true, subtree: true });
        check();
    });
    return () => {
        stop();
        observer?.disconnect();
        clearTimeout(timer);
    };
};
