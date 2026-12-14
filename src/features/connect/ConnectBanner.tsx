import { Speaker } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { trackTitle } from '@/features/shared';
import { useConnect } from '@/stores/connect';
import styles from './Connect.module.css';
import { useConnectPopover } from './popoverStore';

export function ConnectBanner() {
    const { t } = useTranslation();
    const device = useConnect((state) => state.remoteDevice);
    const track = useConnect((state) => state.remote?.track ?? null);
    if (!device) return null;
    return (
        <button
            type="button"
            className={styles.banner}
            onClick={(event) => useConnectPopover.getState().toggle(event.currentTarget)}
        >
            <Speaker aria-hidden="true" />
            <span>
                {track
                    ? t('player.connect.playingTrackOn', { track: trackTitle(track), device: device.name })
                    : t('player.connect.playingOn', { device: device.name })}
            </span>
        </button>
    );
}
