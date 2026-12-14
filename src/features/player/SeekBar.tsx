import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { formatTime } from '@/lib/format';
import { usePlaybackPosition, usePlayer } from '@/stores/player';
import { useSetting } from '@/stores/settings';
import { Slider } from '@/ui';
import styles from './SeekBar.module.css';
import { useWaveform } from './useWaveform';
import { Waveform } from './Waveform';

export function SeekBar({ className }: { className?: string }) {
    const { t } = useTranslation();
    const { position, duration } = usePlaybackPosition();
    const seek = usePlayer((state) => state.seek);
    const track = usePlayer((state) => state.track);
    const loading = usePlayer((state) => state.status === 'loading' || state.buffering);
    const mask = useWaveform(track, useSetting('waveformSeekbar'));
    return (
        <div className={clsx(styles.seek, className)}>
            <span className={styles.time}>{formatTime(position)}</span>
            <Slider
                value={position}
                max={duration || 1}
                label={t('player.seek')}
                size="sm"
                disabled={!duration}
                loading={loading}
                formatValue={formatTime}
                onCommit={seek}
                backdrop={mask && <Waveform mask={mask} />}
                className={clsx(styles.slider, mask && styles.withWaveform)}
            />
            <span className={styles.time}>{formatTime(duration)}</span>
        </div>
    );
}
