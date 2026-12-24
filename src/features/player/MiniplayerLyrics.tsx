import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { activeLine, lyricLines } from '@/engine/lyrics';
import { createLyricsTimeSource } from '@/engine/playback/adapters';
import { getPlayer } from '@/engine/playback/player';
import type { Track } from '@/engine/types';
import { useLyricsOffset } from '@/features/lyrics/clock';
import { useLyricsData } from '@/features/lyrics/useLyrics';
import { Spinner } from '@/ui';
import styles from './Miniplayer.module.css';

export function MiniplayerLyrics({ track, win }: { track: Track; win: Window }) {
    const { t } = useTranslation();
    const data = useLyricsData(track);
    const offset = useLyricsOffset();
    const lines = useMemo(() => lyricLines(data), [data]);
    const [active, setActive] = useState(-1);
    const box = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!lines.length) return;
        const source = createLyricsTimeSource(getPlayer());
        const read = () => setActive(activeLine(lines, source.currentTime() * 1000 - offset));
        read();
        const id = win.setInterval(read, 100);
        return () => win.clearInterval(id);
    }, [lines, offset, win]);

    useEffect(() => {
        const node = box.current;
        if (!node || !lines.length) return;
        const line = node.children[Math.max(0, active)] as HTMLElement | undefined;
        if (!line) return;
        const calm = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
        node.scrollTo({
            top: line.offsetTop - (node.clientHeight - line.offsetHeight) / 2,
            behavior: calm ? 'auto' : 'smooth',
        });
    }, [active, lines, win]);

    if (data === undefined)
        return (
            <div className={styles.lyricsNote}>
                <Spinner />
            </div>
        );
    if (lines.length)
        return (
            <div ref={box} className={styles.lyrics} data-synced="">
                {lines.map((line, index) => (
                    <p key={index} className={clsx(styles.line, index === active && styles.lineActive)}>
                        {line.text}
                    </p>
                ))}
            </div>
        );
    if (data?.plain)
        return (
            <div className={styles.lyrics}>
                <p className={styles.plain}>{data.plain}</p>
            </div>
        );
    return <div className={styles.lyricsNote}>{t('player.panels.noLyrics')}</div>;
}
