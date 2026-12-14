import { Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Album, UserPlaylist } from '@/engine/types';
import { AlbumCard, UserPlaylistCard } from '@/features/shared';
import { i18n } from '@/i18n';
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
    if (
        await confirm({
            title: i18n.t('catalog.home.jumpBackIn.clearConfirm'),
            confirmLabel: i18n.t('catalog.home.jumpBackIn.clear'),
            danger: true,
        })
    )
        useLibrary.getState().clearRecents();
};

export function JumpBackIn() {
    const { t } = useTranslation();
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
            <Section title={t('catalog.home.jumpBackIn.title')}>
                <EmptyState compact title={t('catalog.home.jumpBackIn.empty')} />
            </Section>
        );
    return (
        <Shelf
            title={t('catalog.home.jumpBackIn.title')}
            actions={
                <IconButton
                    label={t('catalog.home.jumpBackIn.clearLabel')}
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
