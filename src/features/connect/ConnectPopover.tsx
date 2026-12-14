import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useConnect } from '@/stores/connect';
import { Portal } from '@/ui/overlay/Portal';
import { useAnchoredPosition } from '@/ui/overlay/useAnchoredPosition';
import { useDismiss } from '@/ui/overlay/useDismiss';
import { useLayer } from '@/ui/overlay/useLayer';
import styles from './Connect.module.css';
import { DeviceList } from './DeviceList';
import { useConnectPopover } from './popoverStore';
import { RemoteCard } from './RemoteCard';

function PopoverSurface({ anchor }: { anchor: HTMLElement }) {
    const { t } = useTranslation();
    const [surface, setSurface] = useState<HTMLDivElement | null>(null);
    const close = useConnectPopover((state) => state.close);
    useAnchoredPosition(surface, anchor, 'top-end', 8);
    useDismiss(surface, anchor, true, close);
    useLayer(true, close);
    return (
        <Portal>
            <div ref={setSurface} role="dialog" aria-label={t('player.connect.devices')} className={styles.popover}>
                <div className={styles.title}>{t('player.connect.devices')}</div>
                <RemoteCard />
                <DeviceList />
                <p className={styles.hint}>{t('player.connect.hint')}</p>
            </div>
        </Portal>
    );
}

export function ConnectPopover() {
    const anchor = useConnectPopover((state) => state.anchor);
    const connected = useConnect((state) => state.connected);
    if (!anchor || !connected || !anchor.isConnected) return null;
    return <PopoverSurface anchor={anchor} />;
}
