import { Speaker } from 'lucide-react';
import { trackTitle } from '@/features/shared';
import { useConnect } from '@/stores/connect';
import styles from './Connect.module.css';
import { useConnectPopover } from './popoverStore';

export function ConnectBanner() {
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
                {track ? `${trackTitle(track)} · ` : ''}Playing on {device.name}
            </span>
        </button>
    );
}
