import type { ReactNode } from 'react';
import { Download, ListMusic, Maximize, MicVocal, Minimize } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLayout } from '@/app/layoutStore';
import { offlineSupported } from '@/engine/offline/files';
import { canSaveOffline } from '@/engine/offline/model';
import type { Track } from '@/engine/types';
import { useLyricsAvailability } from '@/features/lyrics/lyricsAvailability';
import { fullscreenSupported, toggleAppFullscreen, useFullscreen } from './fullscreen';
import { TrackOfflineItem } from '@/features/offline/OfflineMenuItems';
import { downloadTracks, LikeButton } from '@/features/shared';
import { useDownloads } from '@/stores/downloads';
import { usePlayer } from '@/stores/player';
import { IconButton, Menu, MenuItem } from '@/ui';
import styles from './PlayerActions.module.css';
import { AddToPlaylistButton } from './TrackBadges';

export function PanelToggle({ view }: { view: 'queue' | 'lyrics' }) {
    const { t } = useTranslation();
    const open = useLayout((state) => state.sidePanel === view);
    const label = view === 'queue' ? t('common.nouns.queue') : t('common.nouns.lyrics');
    const hideLabel = view === 'queue' ? t('player.panels.hideQueue') : t('player.panels.hideLyrics');
    const trackId = usePlayer((state) => state.track?.id);
    const noLyrics = useLyricsAvailability(
        (state) => view === 'lyrics' && trackId !== undefined && state.known.get(String(trackId)) === false
    );
    const disabled = noLyrics && !open;
    return (
        <IconButton
            label={disabled ? t('player.panels.noLyrics') : open ? hideLabel : label}
            disabled={disabled}
            icon={view === 'queue' ? <ListMusic /> : <MicVocal />}
            size="sm"
            round
            active={open}
            aria-pressed={open}
            onClick={() => useLayout.getState().toggleSidePanel(view)}
        />
    );
}

export function FullscreenToggle() {
    const { t } = useTranslation();
    const on = useFullscreen((state) => state.on);
    if (!fullscreenSupported()) return null;
    return (
        <IconButton
            label={on ? t('player.nowPlaying.exitFullscreen') : t('player.nowPlaying.fullscreen')}
            icon={on ? <Minimize /> : <Maximize />}
            size="sm"
            round
            active={on}
            aria-pressed={on}
            onClick={toggleAppFullscreen}
        />
    );
}

const RADIUS = 15;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function TrackDownloadRing({ trackId, children }: { trackId: Track['id']; children: ReactNode }) {
    const fraction = useDownloads((state) => {
        const job = state.jobs.find((item) => item.key === `track-${trackId}`);
        if (!job || (job.status !== 'queued' && job.status !== 'running')) return null;
        return job.status === 'running' ? (job.progress.fraction ?? 0) : 0;
    });
    return (
        <span className={styles.ringWrap} data-busy={fraction !== null || undefined}>
            {children}
            {fraction !== null && (
                <svg
                    className={styles.ring}
                    viewBox="0 0 36 36"
                    aria-hidden="true"
                    data-indeterminate={fraction === 0 || undefined}
                >
                    <circle className={styles.track} cx="18" cy="18" r={RADIUS} />
                    <circle
                        className={styles.value}
                        cx="18"
                        cy="18"
                        r={RADIUS}
                        strokeDasharray={CIRCUMFERENCE}
                        strokeDashoffset={CIRCUMFERENCE * (1 - Math.max(fraction, 0.06))}
                    />
                </svg>
            )}
        </span>
    );
}

function DownloadButton({ track }: { track: Track }) {
    return (
        <TrackDownloadRing trackId={track.id}>
            <DownloadControl track={track} />
        </TrackDownloadRing>
    );
}

function DownloadControl({ track }: { track: Track }) {
    const { t } = useTranslation();
    if (!offlineSupported || !canSaveOffline(track)) {
        return (
            <IconButton
                label={t('common.actions.download')}
                icon={<Download />}
                size="sm"
                round
                onClick={() => void downloadTracks([track])}
            />
        );
    }
    return (
        <Menu
            label={t('common.actions.download')}
            placement="top-end"
            trigger={(props) => (
                <IconButton {...props} label={t('common.actions.download')} icon={<Download />} size="sm" round />
            )}
        >
            <MenuItem icon={<Download />} onSelect={() => void downloadTracks([track])}>
                {t('player.download.file')}
            </MenuItem>
            <TrackOfflineItem track={track} />
        </Menu>
    );
}

export function TrackActions({ track }: { track: Track }) {
    return (
        <>
            <LikeButton kind="track" item={track} />
            <AddToPlaylistButton track={track} size="sm" />
            <DownloadButton track={track} />
        </>
    );
}
