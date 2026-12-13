import { useEffect } from 'react';
import { startConnect } from '@/stores/connect';
import { toast } from '@/ui';
import { ConnectPopover } from './ConnectPopover';

export function ConnectMount() {
    useEffect(() => startConnect((name) => toast(`Playback moved to ${name ?? 'another device'}`)), []);
    return <ConnectPopover />;
}
