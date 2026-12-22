import { SkipBack, SkipForward } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { trackTitle } from '@/features/shared';
import { getTrackArtists } from '@/lib/track';
import { remotePosition, useConnect } from '@/stores/connect';
import { Button, Cover, IconButton, PlayPauseIcon, ProgressBar } from '@/ui';
import styles from './Connect.module.css';
import { useCovers } from '@/stores/customCovers';

const TICK_MS = 1000;

const useTick = (active: boolean): void => {
    const [, setTick] = useState(0);
    useEffect(() => {
        if (!active) return;
        const id = window.setInterval(() => setTick((tick) => tick + 1), TICK_MS);
        return () => window.clearInterval(id);
    }, [active]);
};

export function RemoteCard() {
    const covers = useCovers();
    const { t } = useTranslation();
    const device = useConnect((state) => state.remoteDevice);
    const remote = useConnect((state) => state.remote);
    const selfId = useConnect((state) => state.selfId);
    const { command, transfer } = useConnect.getState();
    useTick(remote?.playing ?? false);
    const track = remote?.track;
    if (!device || !remote || !track) return null;
    const progress = remote.duration ? remotePosition() / remote.duration : 0;
    return (
        <>
            <div className={styles.remote}>
                <Cover src={covers.track(track, 160)} size="md" />
                <div className={styles.remoteInfo}>
                    <div className={styles.remoteTitle}>{trackTitle(track)}</div>
                    <div className={styles.remoteArtist}>{getTrackArtists(track)}</div>
                    <ProgressBar
                        value={progress}
                        label={t('player.connect.remoteProgress')}
                        tone="success"
                        className={styles.bar}
                    />
                </div>
            </div>
            <div className={styles.controls}>
                <IconButton
                    label={t('common.actions.previous')}
                    icon={<SkipBack />}
                    size="sm"
                    round
                    onClick={() => command('previous')}
                />
                <IconButton
                    label={remote.playing ? t('common.actions.pause') : t('common.actions.play')}
                    icon={<PlayPauseIcon playing={remote.playing} />}
                    size="sm"
                    round
                    onClick={() => command('toggle')}
                />
                <IconButton
                    label={t('common.actions.next')}
                    icon={<SkipForward />}
                    size="sm"
                    round
                    onClick={() => command('next')}
                />
                <Button size="sm" pill className={styles.here} onClick={() => transfer(selfId)}>
                    {t('player.connect.playHere')}
                </Button>
            </div>
        </>
    );
}
