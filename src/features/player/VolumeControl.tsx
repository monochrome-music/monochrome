import clsx from 'clsx';
import { Volume1, Volume2, VolumeX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '@/i18n/format';
import { usePlayer } from '@/stores/player';
import { IconButton, Slider } from '@/ui';
import styles from './VolumeControl.module.css';

const percent = (value: number) => formatNumber(value, { style: 'percent', maximumFractionDigits: 0 });

export function VolumeControl({ className }: { className?: string }) {
    const { t } = useTranslation();
    const volume = usePlayer((state) => state.volume);
    const muted = usePlayer((state) => state.muted);
    const { setVolume, toggleMute } = usePlayer.getState();
    const silent = muted || volume === 0;

    return (
        <div className={clsx(styles.volume, className)}>
            <IconButton
                label={muted ? t('player.volume.unmute') : t('player.volume.mute')}
                icon={silent ? <VolumeX /> : volume < 0.5 ? <Volume1 /> : <Volume2 />}
                size="sm"
                round
                onClick={toggleMute}
            />
            <Slider
                value={muted ? 0 : volume}
                step={0.01}
                label={t('player.volume.label')}
                size="sm"
                formatValue={percent}
                onChange={setVolume}
                className={styles.slider}
            />
        </div>
    );
}
