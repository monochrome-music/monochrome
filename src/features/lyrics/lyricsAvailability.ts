import { create } from 'zustand';
import type { Track } from '@/engine/types';
import { type AmLyricsElement, withShadowRoot } from './amLyrics';

const MAX_KNOWN = 200;

export const useLyricsAvailability = create<{ known: Map<string, boolean> }>(() => ({ known: new Map() }));

export const setLyricsAvailability = (id: Track['id'], available: boolean) => {
    const known = useLyricsAvailability.getState().known;
    if (known.get(String(id)) === available) return;
    const next = new Map(known);
    next.delete(String(id));
    next.set(String(id), available);
    if (next.size > MAX_KNOWN) next.delete(next.keys().next().value ?? '');
    useLyricsAvailability.setState({ known: next });
};

export const useLyricsAvailable = (id: Track['id']): boolean | undefined =>
    useLyricsAvailability((state) => state.known.get(String(id)));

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
