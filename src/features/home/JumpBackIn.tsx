import { Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import type { Album, UserPlaylist } from '@/engine/types';
import { AlbumCard, UserPlaylistCard } from '@/features/shared';
import { useLibrary } from '@/stores/library';
import { confirm, EmptyState, IconButton, Section, Shelf } from '@/ui';
import { shuffle } from './personalize';

const PER_KIND = 4;
const MAX_ITEMS = 6;

type RecentItem = Album | UserPlaylist;

const renderItem = (item: RecentItem) =>
    'kind' in item ? (
        <AlbumCard key={`album:${item.id}`} album={item} />
    ) : (
        <UserPlaylistCard key={`user:${item.id}`} playlist={item} />
    );

const clear = async () => {
    if (await confirm({ title: 'Clear recent activity?', confirmLabel: 'Clear', danger: true }))
        useLibrary.getState().clearRecents();
};

export function JumpBackIn() {
    const recents = useLibrary((state) => state.recents);
    const items = useMemo(
        () =>
            shuffle<RecentItem>([
                ...recents.albums.slice(0, PER_KIND),
                ...recents.playlists.filter((item): item is UserPlaylist => !('kind' in item)).slice(0, PER_KIND),
            ]).slice(0, MAX_ITEMS),
        [recents]
    );

    if (!items.length)
        return (
            <Section title="Jump Back In">
                <EmptyState compact title="No recent items yet..." />
            </Section>
        );
    return (
        <Shelf
            title="Jump Back In"
            actions={
                <IconButton
                    label="Clear recent activity"
                    icon={<Trash2 />}
                    variant="secondary"
                    size="sm"
                    onClick={() => void clear()}
                />
            }
        >
            {items.map(renderItem)}
        </Shelf>
    );
}
