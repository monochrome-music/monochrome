import { useEffect, useRef } from 'react';
import type { Track } from '@/engine/types';
import { usePlayer } from '@/stores/player';
import { useQueue } from '@/stores/queue';
import { useSetting } from '@/stores/settings';
import { createAmLyrics, loadAmLyrics } from './amLyrics';
import { installLyricsFetchMemo } from './fetchMemo';
import { setLyricsAvailability, useLyricsAvailability, watchLyricsAvailability } from './lyricsAvailability';

const AHEAD = 3;
const AHEAD_DELAY_MS = 1500;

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

const upcomingKey = (state: ReturnType<typeof useQueue.getState>): string =>
    state.items
        .slice(state.index + 1, state.index + 1 + AHEAD)
        .map((entry) => entry.track.id)
        .join('|');

const upcomingTracks = (): Track[] => {
    const { items, index } = useQueue.getState();
    return items.slice(index + 1, index + 1 + AHEAD).map((entry) => entry.track);
};

const probe = (track: Track, noBlur: boolean, keepAlive: boolean): (() => void) => {
    if (track.source.type === 'podcast') {
        setLyricsAvailability(track.id, false);
        return () => {};
    }
    let dispose: (() => void) | null = null;
    let cancelled = false;
    void loadAmLyrics().then(() => {
        if (cancelled) return;
        const lyrics = createAmLyrics(track, { large: false, noBlur, romaji: false });
        getHolder().appendChild(lyrics.element);
        const stopWatching = watchLyricsAvailability(lyrics.element, (available) => {
            setLyricsAvailability(track.id, available);
            if (!keepAlive) queueMicrotask(() => dispose?.());
        });
        dispose = () => {
            dispose = null;
            stopWatching();
            lyrics.dispose();
            lyrics.element.remove();
        };
    });
    return () => {
        cancelled = true;
        dispose?.();
    };
};

export function useLyricsPrefetch() {
    const track = usePlayer((state) => state.track);
    const ahead = useQueue(upcomingKey);
    const noBlur = useSetting('disableBlur');
    const probes = useRef(new Map<string, () => void>());

    useEffect(() => {
        if (!track) return;
        installLyricsFetchMemo();
        return probe(track, noBlur, true);
    }, [track, noBlur]);

    useEffect(() => {
        const running = probes.current;
        const wanted = new Set(ahead ? ahead.split('|') : []);
        for (const [id, stop] of running) {
            if (wanted.has(id)) continue;
            stop();
            running.delete(id);
        }
        const timer = setTimeout(() => {
            installLyricsFetchMemo();
            const known = useLyricsAvailability.getState().known;
            for (const next of upcomingTracks()) {
                const id = String(next.id);
                if (running.has(id) || known.has(id)) continue;
                running.set(id, probe(next, noBlur, false));
            }
        }, AHEAD_DELAY_MS);
        return () => clearTimeout(timer);
    }, [ahead, noBlur]);

    useEffect(() => {
        const running = probes.current;
        return () => {
            for (const stop of running.values()) stop();
            running.clear();
        };
    }, []);
}
