import { Speaker } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useConnect } from '@/stores/connect';
import { IconButton } from '@/ui';
import { useConnectPopover } from './popoverStore';

export function ConnectButton() {
    const { t } = useTranslation();
    const connected = useConnect((state) => state.connected);
    const remote = useConnect((state) => !!state.remoteDevice);
    const open = useConnectPopover((state) => !!state.anchor);
    if (!connected) return null;
    return (
        <IconButton
            label={t('player.connect.connect')}
            icon={<Speaker />}
            size="sm"
            round
            active={remote}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={(event) => useConnectPopover.getState().toggle(event.currentTarget)}
        />
    );
}
