import { useEffect, useEffectEvent, useRef } from 'react';
import { getPlayer } from '@/engine/playback/player';
import type { Track } from '@/engine/types';
import { useSetting } from '@/stores/settings';
import { type AmLyricsElement, createAmLyrics, loadAmLyrics } from './amLyrics';
import { attachLyricsClock } from './clock';
import { watchLyricsAvailability } from './lyricsAvailability';
import { useProviderPrefs, useRomajiMode } from './useLyrics';
import styles from './LyricsView.module.css';

const seekTo = (event: Event) => {
    const { timestamp } = (event as CustomEvent<{ timestamp?: number }>).detail;
    if (timestamp === undefined) return;
    getPlayer().seek(timestamp / 1000, { resume: true });
};

interface LyricsViewProps {
    track: Track;
    large?: boolean;
    onAvailability?: (available: boolean) => void;
    onElement?: (element: AmLyricsElement | null) => void;
}

export function LyricsView({ track, large = false, onAvailability, onElement }: LyricsViewProps) {
    const host = useRef<HTMLDivElement>(null);
    const reportAvailability = useEffectEvent((available: boolean) => onAvailability?.(available));
    const reportElement = useEffectEvent((element: AmLyricsElement | null) => onElement?.(element));
    const noBlur = useSetting('disableBlur');
    const romaji = useRomajiMode();
    const providers = useProviderPrefs();

    useEffect(() => {
        const container = host.current;
        if (!container) return;
        if (track.source.type === 'podcast') {
            reportAvailability(false);
            return;
        }
        let dispose: (() => void) | null = null;
        let cancelled = false;
        void loadAmLyrics().then(() => {
            if (cancelled) return;
            const lyrics = createAmLyrics(track, { large, noBlur, romaji });
            container.replaceChildren(lyrics.element);
            lyrics.element.addEventListener('line-click', seekTo);
            reportElement(lyrics.element);
            const detachClock = attachLyricsClock(lyrics.element);
            const stopWatching = watchLyricsAvailability(lyrics.element, reportAvailability);
            dispose = () => {
                reportElement(null);
                stopWatching();
                detachClock();
                lyrics.dispose();
                lyrics.element.removeEventListener('line-click', seekTo);
                container.replaceChildren();
            };
        });
        return () => {
            cancelled = true;
            dispose?.();
        };
    }, [track, large, noBlur, romaji, providers]);

    return <div ref={host} className={styles.host} />;
}
