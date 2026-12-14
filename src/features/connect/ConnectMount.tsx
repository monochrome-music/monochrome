import { useEffect } from 'react';
import { i18n } from '@/i18n';
import { startConnect } from '@/stores/connect';
import { toast } from '@/ui';
import { ConnectPopover } from './ConnectPopover';

export function ConnectMount() {
    useEffect(
        () =>
            startConnect((name) =>
                toast(name ? i18n.t('player.connect.moved', { device: name }) : i18n.t('player.connect.movedElsewhere'))
            ),
        []
    );
    return <ConnectPopover />;
}
