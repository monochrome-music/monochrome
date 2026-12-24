import clsx from 'clsx';
import { Maximize2, MicVocal, PictureInPicture2 } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { getPlayer } from '@/engine/playback/player';
import type { Track } from '@/engine/types';
import { formatTime } from '@/lib/format';
import { LikeButton, trackTitle } from '@/features/shared';
import { getTrackArtists } from '@/lib/track';
import { routeToRemote } from '@/stores/connect';
import { usePlayer } from '@/stores/player';
import { useSettingState } from '@/stores/settings';
import { IconButton } from '@/ui';
import {
    closeMiniplayer,
    miniplayerSupported,
    setMiniplayerTitle,
    toggleMiniplayer,
    useMiniplayer,
} from './miniplayerWindow';
import styles from './Miniplayer.module.css';
import { MiniplayerLyrics } from './MiniplayerLyrics';
import { TransportControls } from './TransportControls';
import { useCovers } from '@/stores/customCovers';

const readPosition = () => {
    const media = getPlayer().core.active;
    const duration = Number.isFinite(media.duration) ? media.duration : 0;
    return { position: media.currentTime || 0, duration: duration || (usePlayer.getState().track?.duration ?? 0) };
};

function Progress({ win }: { win: Window }) {
    const [state, setState] = useState(readPosition);
    const [scrub, setScrub] = useState<number | null>(null);
    const bar = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const id = win.setInterval(() => setState(readPosition()), 250);
        return () => win.clearInterval(id);
    }, [win]);

    const fractionAt = (event: ReactPointerEvent) => {
        const rect = bar.current?.getBoundingClientRect();
        if (!rect?.width) return 0;
        return Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    };
    const shown = scrub ?? (state.duration ? state.position / state.duration : 0);

    return (
        <div className={styles.progress}>
            <span className={styles.time}>{formatTime(scrub === null ? state.position : scrub * state.duration)}</span>
            <div
                ref={bar}
                className={styles.bar}
                role="presentation"
                onPointerDown={(event) => {
                    if (!state.duration) return;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    setScrub(fractionAt(event));
                }}
                onPointerMove={(event) => {
                    if (scrub !== null) setScrub(fractionAt(event));
                }}
                onPointerUp={(event) => {
                    if (scrub === null) return;
                    const seconds = fractionAt(event) * state.duration;
                    setScrub(null);
                    setState((prev) => ({ ...prev, position: seconds }));
                    usePlayer.getState().seek(seconds);
                }}
                onPointerCancel={() => setScrub(null)}
            >
                <div className={styles.fill} style={{ width: `${shown * 100}%` }} />
            </div>
            <span className={styles.time}>{formatTime(state.duration)}</span>
        </div>
    );
}

function MiniplayerView({ track, win, native }: { track: Track; win: Window; native: boolean }) {
    const { t } = useTranslation();
    const covers = useCovers();
    const title = trackTitle(track);
    const artists = getTrackArtists(track);
    const cover = covers.track(track, 640);
    const [lyrics, setLyrics] = useSettingState('miniplayerLyrics');
    const hasLyrics = track.source?.type !== 'podcast';
    const showLyrics = lyrics && hasLyrics;

    useEffect(() => {
        if (!native) setMiniplayerTitle(win, `${title} · ${artists}`);
    }, [win, native, title, artists]);

    useEffect(() => {
        if (native) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.target instanceof HTMLElement && event.target.closest('button')) return;
            const player = usePlayer.getState();
            if (event.code === 'Space') {
                event.preventDefault();
                if (!routeToRemote('toggle')) void player.togglePlay();
            } else if (event.code === 'ArrowRight' || event.code === 'ArrowLeft') {
                event.preventDefault();
                if (event.shiftKey) {
                    if (event.code === 'ArrowRight') {
                        if (!routeToRemote('next')) void player.next();
                    } else if (!routeToRemote('previous')) player.prev();
                    return;
                }
                const { position, duration } = readPosition();
                const delta = event.code === 'ArrowRight' ? 10 : -10;
                player.seek(Math.min(Math.max(0, position + delta), duration || position + delta));
            }
        };
        win.document.addEventListener('keydown', onKey);
        return () => win.document.removeEventListener('keydown', onKey);
    }, [win, native]);

    return (
        <div className={clsx(styles.root, native && styles.native)}>
            {cover && <img className={styles.backdrop} src={cover} alt="" aria-hidden="true" />}
            {cover && !showLyrics && <img className={styles.art} src={cover} alt="" />}
            {showLyrics && <MiniplayerLyrics key={track.id} track={track} win={win} />}
            <div className={styles.shade} />
            <div className={styles.panel}>
                <div className={styles.meta}>
                    <div className={styles.text}>
                        <span className={styles.title} title={title}>
                            {title}
                        </span>
                        <span className={styles.artist} title={artists}>
                            {artists}
                        </span>
                    </div>
                    {hasLyrics && (
                        <IconButton
                            label={lyrics ? t('player.miniplayer.hideLyrics') : t('player.miniplayer.showLyrics')}
                            icon={<MicVocal />}
                            size="sm"
                            round
                            active={lyrics}
                            aria-pressed={lyrics}
                            onClick={() => setLyrics(!lyrics)}
                        />
                    )}
                    <LikeButton kind="track" item={track} />
                    {native && (
                        <IconButton
                            label={t('player.miniplayer.close')}
                            icon={<Maximize2 />}
                            size="sm"
                            round
                            onClick={closeMiniplayer}
                        />
                    )}
                </div>
                <Progress win={win} />
                <TransportControls />
            </div>
        </div>
    );
}

export function MiniplayerHost() {
    const { win, native } = useMiniplayer();
    const track = usePlayer((state) => state.track);
    useEffect(() => {
        const close = () => closeMiniplayer();
        window.addEventListener('pagehide', close);
        return () => {
            window.removeEventListener('pagehide', close);
            closeMiniplayer();
        };
    }, []);
    if (!win || !track) return null;
    return createPortal(<MiniplayerView track={track} win={win} native={native} />, win.document.body);
}

export function MiniplayerButton() {
    const { t } = useTranslation();
    const open = useMiniplayer((state) => state.win !== null);
    if (!miniplayerSupported()) return null;
    return (
        <IconButton
            label={open ? t('player.miniplayer.close') : t('player.miniplayer.open')}
            icon={<PictureInPicture2 />}
            size="sm"
            round
            active={open}
            aria-pressed={open}
            onClick={toggleMiniplayer}
        />
    );
}
