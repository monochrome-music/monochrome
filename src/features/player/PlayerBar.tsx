import { ListMusic } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLayout } from '@/app/layoutStore';
import { ConnectBanner, ConnectButton } from '@/features/connect';
import { LikeButton } from '@/features/shared';
import { usePlayer } from '@/stores/player';
import { IconButton } from '@/ui';
import { MiniplayerButton, MiniplayerHost } from './Miniplayer';
import { PartyButton } from './PartyButton';
import { FullscreenToggle, PanelToggle, TrackActions } from './PlayerActions';
import styles from './PlayerBar.module.css';
import { RadioIndicator } from './RadioIndicator';
import { SeekBar } from './SeekBar';
import { SleepTimerButton } from './SleepTimer';
import { AddToPlaylistButton } from './TrackBadges';
import { TrackInfo } from './TrackInfo';
import { TransportControls } from './TransportControls';
import { usePlaybackNotices } from './usePlaybackNotices';
import { useTabTitle } from './useTabTitle';
import { VolumeControl } from './VolumeControl';

export function PlayerBar() {
    const { t } = useTranslation();
    const track = usePlayer((state) => state.track);
    usePlaybackNotices();
    useTabTitle(track);
    if (!track) return null;
    return (
        <div className={styles.bar} role="region" aria-label={t('player.bar.label')}>
            <MiniplayerHost />
            <ConnectBanner />
            <RadioIndicator />
            <div className={styles.info}>
                <TrackInfo track={track} />
            </div>
            <div className={styles.center}>
                <SeekBar className={styles.seek} />
                <TransportControls className={styles.controls} />
            </div>
            <div className={styles.right}>
                <div className={styles.actions}>
                    <PartyButton />
                    <TrackActions track={track} />
                    <PanelToggle view="lyrics" />
                    <ConnectButton />
                    <MiniplayerButton />
                    <PanelToggle view="queue" />
                    <FullscreenToggle />
                </div>
                <div className={styles.output}>
                    <VolumeControl />
                    <SleepTimerButton />
                </div>
            </div>
            <div className={styles.mobileActions}>
                <PartyButton />
                <LikeButton kind="track" item={track} />
                <PanelToggle view="lyrics" />
                <AddToPlaylistButton track={track} size="sm" />
                <SleepTimerButton />
                <ConnectButton />
                <IconButton
                    label={t('common.nouns.queue')}
                    icon={<ListMusic />}
                    size="sm"
                    round
                    onClick={() => useLayout.getState().toggleSidePanel('queue')}
                />
            </div>
        </div>
    );
}
