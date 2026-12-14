import clsx from 'clsx';
import { Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { REPEAT, type RepeatMode } from '@/engine/playback/queue-model';
import type { MessageKey } from '@/i18n/keys';
import { hapticLight, hapticMedium } from '@/lib/haptics';
import { routeToRemote } from '@/stores/connect';
import { usePlayer } from '@/stores/player';
import { IconButton, PlayPauseIcon } from '@/ui';
import styles from './TransportControls.module.css';

const REPEAT_LABEL: Record<RepeatMode, MessageKey> = {
    [REPEAT.OFF]: 'player.transport.repeatOff',
    [REPEAT.ALL]: 'player.transport.repeatAll',
    [REPEAT.ONE]: 'player.transport.repeatOne',
};

export function TransportControls({ size = 'md', className }: { size?: 'md' | 'lg'; className?: string }) {
    const { t } = useTranslation();
    const status = usePlayer((state) => state.status);
    const buffering = usePlayer((state) => state.buffering);
    const shuffle = usePlayer((state) => state.shuffle);
    const repeat = usePlayer((state) => state.repeat);
    const player = usePlayer.getState();
    const playing = status === 'playing';
    const loading = status === 'loading' || buffering;
    const small = size === 'md' ? 'sm' : 'md';

    return (
        <div className={clsx(styles.controls, styles[size], className)}>
            <IconButton
                label={shuffle ? t('player.transport.disableShuffle') : t('player.transport.enableShuffle')}
                icon={<Shuffle />}
                size={small}
                round
                active={shuffle}
                aria-pressed={shuffle}
                className={styles.toggle}
                onClick={() => {
                    hapticLight();
                    player.toggleShuffle();
                }}
            />
            <IconButton
                label={t('common.actions.previous')}
                icon={<SkipBack />}
                size={small}
                round
                onClick={() => {
                    hapticMedium();
                    if (!routeToRemote('previous')) player.prev();
                }}
            />
            <IconButton
                label={playing ? t('common.actions.pause') : t('common.actions.play')}
                icon={<PlayPauseIcon playing={playing} loading={loading} />}
                variant="primary"
                size={size}
                round
                className={styles.play}
                onClick={() => {
                    hapticMedium();
                    if (!routeToRemote('toggle')) void player.togglePlay();
                }}
            />
            <IconButton
                label={t('common.actions.next')}
                icon={<SkipForward />}
                size={small}
                round
                onClick={() => {
                    hapticMedium();
                    if (!routeToRemote('next')) void player.next();
                }}
            />
            <IconButton
                label={t(REPEAT_LABEL[repeat])}
                icon={repeat === REPEAT.ONE ? <Repeat1 /> : <Repeat />}
                size={small}
                round
                active={repeat !== REPEAT.OFF}
                aria-pressed={repeat !== REPEAT.OFF}
                className={styles.toggle}
                onClick={() => {
                    hapticLight();
                    player.cycleRepeat();
                }}
            />
        </div>
    );
}
