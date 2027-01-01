import { ListPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Track } from '@/engine/types';
import { openAddToPlaylist, QualityBadge, TrackQualityBadge } from '@/features/shared';
import { useOfflineProbe } from '@/stores/offline';
import { usePlayer } from '@/stores/player';
import { IconButton } from '@/ui';

export function PlayingQualityBadge({ track }: { track: Track }) {
    const served = usePlayer((state) => state.served);
    const saved = useOfflineProbe(track.id);
    if (!served) return <TrackQualityBadge track={track} />;
    return <QualityBadge served={served} spectrima={track.source.type === 'catalog' && !saved} />;
}

export function AddToPlaylistButton({ track, size }: { track: Track; size?: 'sm' }) {
    const { t } = useTranslation();
    return (
        <IconButton
            label={t('common.actions.addToPlaylist')}
            icon={<ListPlus />}
            size={size}
            round
            onClick={() => openAddToPlaylist([track])}
        />
    );
}
