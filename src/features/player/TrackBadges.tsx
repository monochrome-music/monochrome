import { ListPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Track } from '@/engine/types';
import { openAddToPlaylist, QualityBadge, TrackQualityBadge } from '@/features/shared';
import { usePlayer } from '@/stores/player';
import { IconButton } from '@/ui';

export function PlayingQualityBadge({ track }: { track: Track }) {
    const served = usePlayer((state) => state.served);
    return served ? <QualityBadge served={served} /> : <TrackQualityBadge track={track} />;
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
