import clsx from 'clsx';
import { Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from 'lucide-react';
import { REPEAT } from '@/engine/playback/queue-model';
import { hapticLight, hapticMedium } from '@/lib/haptics';
import { routeToRemote } from '@/stores/connect';
import { usePlayer } from '@/stores/player';
import { IconButton, PlayPauseIcon } from '@/ui';
import styles from './TransportControls.module.css';

const REPEAT_LABEL = { [REPEAT.OFF]: 'Repeat off', [REPEAT.ALL]: 'Repeat all', [REPEAT.ONE]: 'Repeat one' };

export function TransportControls({ size = 'md', className }: { size?: 'md' | 'lg'; className?: string }) {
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
                label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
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
                label="Previous"
                icon={<SkipBack />}
                size={small}
                round
                onClick={() => {
                    hapticMedium();
                    if (!routeToRemote('previous')) player.prev();
                }}
            />
            <IconButton
                label={playing ? 'Pause' : 'Play'}
                icon={<PlayPauseIcon playing={playing} loading={loading && !playing} />}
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
                label="Next"
                icon={<SkipForward />}
                size={small}
                round
                onClick={() => {
                    hapticMedium();
                    if (!routeToRemote('next')) void player.next();
                }}
            />
            <IconButton
                label={REPEAT_LABEL[repeat]}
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
