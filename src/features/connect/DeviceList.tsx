import clsx from 'clsx';
import { Laptop, Smartphone, Speaker, Tablet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { deviceName } from '@/engine/connect/device';
import type { DeviceKind } from '@/engine/connect/types';
import { useConnect } from '@/stores/connect';
import styles from './Connect.module.css';

const KIND_ICON = { phone: Smartphone, tablet: Tablet, computer: Laptop };

function DeviceIcon({ kind }: { kind?: DeviceKind }) {
    const Icon = kind ? KIND_ICON[kind] : Speaker;
    return <Icon aria-hidden="true" />;
}

export function DeviceList() {
    const { t } = useTranslation();
    const selfId = useConnect((state) => state.selfId);
    const selfKind = useConnect((state) => state.selfKind);
    const customName = useConnect((state) => state.customName);
    const devices = useConnect((state) => state.devices);
    const active = useConnect((state) => state.active);
    const transfer = useConnect((state) => state.transfer);
    const rows = [
        { id: selfId, name: t('player.connect.thisDevice', { name: customName || deviceName() }), kind: selfKind },
        ...devices.filter((device) => device.id !== selfId),
    ];
    return (
        <div className={styles.list}>
            {rows.map((device) => {
                const current = device.id === active || (device.id === selfId && !active);
                return (
                    <button
                        key={device.id}
                        type="button"
                        className={clsx(styles.device, current && styles.current)}
                        aria-current={current || undefined}
                        onClick={() => transfer(device.id)}
                    >
                        <DeviceIcon kind={device.kind} />
                        <span className={styles.deviceName}>{device.name}</span>
                        {current && active && <span className={styles.live}>{t('player.connect.playing')}</span>}
                    </button>
                );
            })}
        </div>
    );
}
