import { ListPlus } from 'lucide-react';
import type { Track } from '@/engine/types';
import { openAddToPlaylist, QualityBadge } from '@/features/shared';
import { usePlayer } from '@/stores/player';
import { IconButton } from '@/ui';

export function PlayingQualityBadge({ track }: { track: Track }) {
    const served = usePlayer((state) => state.served);
    return served ? <QualityBadge served={served} /> : <QualityBadge quality={track.audioQuality} />;
}

export function AddToPlaylistButton({ track, size }: { track: Track; size?: 'sm' }) {
    return (
        <IconButton
            label="Add to playlist"
            icon={<ListPlus />}
            size={size}
            round
            onClick={() => openAddToPlaylist([track])}
        />
    );
}
