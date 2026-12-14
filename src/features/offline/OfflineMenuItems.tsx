import { HardDriveDownload, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { offlineSupported } from '@/engine/offline/files';
import { canSaveOffline } from '@/engine/offline/model';
import type { Track } from '@/engine/types';
import { useCollectionOffline, useOfflineStatus } from '@/stores/offline';
import { MenuItem } from '@/ui';
import { toggleOffline } from './actions';

export function TrackOfflineItem({ track }: { track: Track }) {
    const status = useOfflineStatus(track.id);
    const { t } = useTranslation();
    if (!offlineSupported || !canSaveOffline(track)) return null;
    return (
        <MenuItem
            icon={status === 'saved' ? <Trash2 /> : <HardDriveDownload />}
            disabled={status === 'pending'}
            onSelect={() => void toggleOffline([track], track.title)}
        >
            {status === 'saved'
                ? t('shared.offline.removeDownload')
                : status === 'pending'
                  ? t('shared.offline.downloading')
                  : t('shared.offline.download')}
        </MenuItem>
    );
}

export function CollectionOfflineItem({ collection, onSelect }: { collection: string; onSelect: () => void }) {
    const saved = useCollectionOffline(collection);
    const { t } = useTranslation();
    if (!offlineSupported) return null;
    return (
        <MenuItem icon={saved ? <Trash2 /> : <HardDriveDownload />} onSelect={onSelect}>
            {saved ? t('shared.offline.removeDownload') : t('shared.offline.download')}
        </MenuItem>
    );
}
