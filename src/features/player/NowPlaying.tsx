import clsx from 'clsx';
import { ChevronDown, Maximize, MicVocal, Minimize } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import type { Track } from '@/engine/types';
import { setLyricsAvailability, useLyricsAvailable } from '@/features/lyrics/lyricsAvailability';
import { LyricsView } from '@/features/lyrics/LyricsView';
import { LikeButton, TrackAlbumLink, TrackArtistLinks } from '@/features/shared';
import { ensureVisualizerConsent } from '@/features/visualizer/controls';
import { Visualizer } from '@/features/visualizer/Visualizer';
import { VisualizerMenu } from '@/features/visualizer/VisualizerMenu';
import { usePlayer } from '@/stores/player';
import { useQueue } from '@/stores/queue';
import { useSetting } from '@/stores/settings';
import { Cover, IconButton, Marquee } from '@/ui';
import { useLayer } from '@/ui/overlay/useLayer';
import { fullscreenSupported, toggleFullscreen, useFullscreen, useFullscreenWindow } from './fullscreen';
import { FullscreenArtwork } from './FullscreenArtwork';
import styles from './NowPlaying.module.css';
import { DragHandle, UiToggle } from './NowPlayingChrome';
import chrome from './NowPlayingChrome.module.css';
import { useNowPlaying } from './nowPlayingStore';
import { SeekBar } from './SeekBar';
import { AddToPlaylistButton, PlayingQualityBadge } from './TrackBadges';
import { TransportControls } from './TransportControls';
import { useFullscreenHistory } from './useFullscreenHistory';
import { useIdle } from './useIdle';
import { VolumeControl } from './VolumeControl';
import { useCovers } from '@/stores/customCovers';

function UpNext({ className }: { className: string }) {
    const covers = useCovers();
    const { t } = useTranslation();
    const next = useQueue((state) => state.items[state.index + 1]?.track);
    if (!next) return null;
    return (
        <button
            type="button"
            className={clsx(styles.upNext, className)}
            data-idle-hold=""
            onClick={() => void usePlayer.getState().next()}
        >
            <Cover src={covers.track(next, 160)} size="xs" />
            <span className={styles.upNextText}>
                <span className={styles.upNextLabel}>{t('player.nowPlaying.upNext')}</span>
                <span className={styles.upNextTitle}>
                    {t('player.nowPlaying.upNextTrack', { title: next.title, artist: next.artist.name })}
                </span>
            </span>
        </button>
    );
}

interface TopActionsProps {
    lyricsAvailable: boolean;
    showLyrics: boolean;
    onClose: () => void;
}

function TopActions({ lyricsAvailable, showLyrics, onClose }: TopActionsProps) {
    const { t } = useTranslation();
    const fullscreen = useFullscreen((state) => state.on);
    return (
        <>
            <IconButton
                label={t('player.nowPlaying.close')}
                icon={<ChevronDown />}
                variant="glass"
                round
                onClick={onClose}
            />
            {lyricsAvailable && (
                <IconButton
                    label={showLyrics ? t('player.nowPlaying.hideLyrics') : t('player.nowPlaying.showLyrics')}
                    icon={<MicVocal />}
                    variant="glass"
                    round
                    active={showLyrics}
                    aria-pressed={showLyrics}
                    onClick={() => useNowPlaying.getState().toggleLyrics()}
                />
            )}
            <VisualizerMenu />
            {fullscreenSupported() && (
                <IconButton
                    label={fullscreen ? t('player.nowPlaying.exitFullscreen') : t('player.nowPlaying.fullscreen')}
                    icon={fullscreen ? <Minimize /> : <Maximize />}
                    variant="glass"
                    round
                    active={fullscreen}
                    aria-pressed={fullscreen}
                    onClick={toggleFullscreen}
                />
            )}
        </>
    );
}

interface MediaSectionProps {
    track: Track;
    cover: string | null;
    className: string;
    controlsClassName: string;
    idle: boolean;
    onExit: () => void;
}

function MediaSection({ track, cover, className, controlsClassName, idle, onExit }: MediaSectionProps) {
    return (
        <section className={clsx(styles.media, className)}>
            <FullscreenArtwork cover={cover} className={styles.artwork} onExit={onExit} />
            <div className={styles.details}>
                <div className={styles.titleLine}>
                    <h2 className={styles.title}>
                        <Marquee>{track.title}</Marquee>
                    </h2>
                    <PlayingQualityBadge track={track} />
                </div>
                <TrackAlbumLink track={track} className={styles.album} />
                <TrackArtistLinks track={track} className={styles.artists} />
            </div>
            <div className={clsx(styles.controls, controlsClassName)} data-idle-hold="">
                <SeekBar />
                <div className={styles.buttons}>
                    <LikeButton kind="track" item={track} size="md" />
                    <TransportControls size="lg" />
                    <AddToPlaylistButton track={track} />
                </div>
                <VolumeControl className={styles.volume} />
            </div>
            <UpNext className={clsx(idle && chrome.idle)} />
        </section>
    );
}

function NowPlayingView({ track }: { track: Track }) {
    const covers = useCovers();
    const { t } = useTranslation();
    const close = useFullscreenHistory();
    const overlay = useRef<HTMLDivElement>(null);
    const layout = useRef<HTMLDivElement>(null);
    const wantsLyrics = useNowPlaying((state) => state.showLyrics);
    const uiHidden = useNowPlaying((state) => state.uiHidden);
    const lyricsKnown = useLyricsAvailable(track.id);
    const lyricsAvailable = lyricsKnown === true;
    const showLyrics = wantsLyrics && lyricsAvailable;
    const visualizer = useSetting('visualizer');
    const cover = covers.track(track, 1280);
    const idle = useIdle(overlay);
    const fade = clsx(chrome.fadeable, uiHidden && chrome.hidden);
    const idleFade = clsx(chrome.fadeable, idle && chrome.idle);
    useLayer(true, close);
    useFullscreenWindow();

    useLayoutEffect(() => {
        const root = document.documentElement;
        root.setAttribute('data-now-playing', '');
        return () => root.removeAttribute('data-now-playing');
    }, []);

    useEffect(() => {
        if (visualizer) void ensureVisualizerConsent();
    }, [visualizer]);

    return (
        <div
            ref={overlay}
            className={clsx(styles.overlay, showLyrics && styles.withLyrics, idle && chrome.idleCursor)}
            role="dialog"
            aria-modal="true"
            aria-label={t('player.nowPlaying.label')}
            style={cover ? ({ '--np-cover': `url("${cover}")` } as CSSProperties) : undefined}
        >
            <div className={styles.backdrop} aria-hidden="true" />
            <Visualizer cover={cover} />
            <DragHandle target={layout} onDismiss={close} />
            <div className={clsx(styles.topActions, fade, idle && chrome.idle)} data-idle-hold="">
                <TopActions lyricsAvailable={lyricsAvailable} showLyrics={showLyrics} onClose={close} />
            </div>
            <UiToggle overlay={overlay} idle={idle} />
            <div ref={layout} className={clsx(styles.layout, chrome.draggable)}>
                <MediaSection
                    track={track}
                    cover={cover}
                    className={fade}
                    controlsClassName={idleFade}
                    idle={idle}
                    onExit={close}
                />
                {wantsLyrics && lyricsKnown !== false && (
                    <section
                        className={clsx(styles.lyrics, fade, !lyricsAvailable && chrome.lyricsUnavailable)}
                        aria-label={t('common.nouns.lyrics')}
                    >
                        <LyricsView
                            track={track}
                            large
                            onAvailability={(available) => setLyricsAvailability(track.id, available)}
                        />
                    </section>
                )}
            </div>
        </div>
    );
}

export function NowPlaying() {
    const open = useNowPlaying((state) => state.open);
    const track = usePlayer((state) => state.track);
    if (!open || !track) return null;
    return <NowPlayingView track={track} />;
}
