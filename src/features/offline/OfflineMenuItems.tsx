import { HardDriveDownload, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { offlineSupported } from '@/engine/offline/files';
import { canSaveOffline } from '@/engine/offline/model';
import type { Track } from '@/engine/types';
import { useCollectionOffline, useOffline, useOfflineStatus } from '@/stores/offline';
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

interface CollectionOfflineItemProps {
    collection: string;
    tracks?: readonly Track[];
    onSelect: () => void;
}

export function CollectionOfflineItem({ collection, tracks, onSelect }: CollectionOfflineItemProps) {
    const saved = useCollectionOffline(collection);
    const unsaved = useOffline(
        (state) => tracks?.filter((track) => canSaveOffline(track) && !state.saved.has(track.id)).length ?? 0
    );
    const { t } = useTranslation();
    if (!offlineSupported) return null;
    if (saved && unsaved) {
        return (
            <MenuItem icon={<HardDriveDownload />} onSelect={onSelect}>
                {t('shared.offline.downloadNew', { count: unsaved })}
            </MenuItem>
        );
    }
    return (
        <MenuItem icon={saved ? <Trash2 /> : <HardDriveDownload />} onSelect={onSelect}>
            {saved ? t('shared.offline.removeDownload') : t('shared.offline.download')}
        </MenuItem>
    );
}
