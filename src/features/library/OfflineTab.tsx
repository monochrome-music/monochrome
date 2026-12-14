import { HardDriveDownload, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { removeOffline } from '@/engine/offline/library';
import type { Track } from '@/engine/types';
import { CollectionActions, ConnectedTrackList, NoMatches, usePlayCollection } from '@/features/shared';
import { i18n } from '@/i18n';
import { formatBytes } from '@/lib/format';
import { getTrackArtists } from '@/lib/track';
import { useOffline } from '@/stores/offline';
import { confirm, EmptyState, IconButton } from '@/ui';
import styles from './Library.module.css';
import { matchQuery } from './matchQuery';

const SEPARATOR = ' · ';

const SOURCE = { key: 'offline-tracks' };

const removeAll = async (tracks: readonly Track[], usage: number) => {
    const ok = await confirm({
        title: i18n.t('library.offline.removeConfirm.title'),
        description: i18n.t('library.offline.removeConfirm.description', {
            count: tracks.length,
            size: formatBytes(usage),
        }),
        confirmLabel: i18n.t('common.actions.remove'),
        danger: true,
    });
    if (ok) await removeOffline(tracks.map((track) => track.id));
};

export function OfflineTab({ query }: { query: string }) {
    const { t } = useTranslation();
    const saved = useOffline((state) => state.tracks);
    const usage = useOffline((state) => state.usage);
    const tracks = saved.filter((track) => matchQuery(query, track.title, getTrackArtists(track), track.album?.title));
    const playback = usePlayCollection(SOURCE, () => tracks);

    if (!saved.length)
        return (
            <EmptyState
                icon={<HardDriveDownload />}
                title={t('library.offline.empty.title')}
                description={t('library.offline.empty.description')}
            />
        );
    if (!tracks.length) return <NoMatches />;

    return (
        <>
            <div className={styles.listActions}>
                <CollectionActions playback={playback} playLabel={t('common.actions.play')}>
                    <IconButton
                        label={t('library.offline.removeAll')}
                        icon={<Trash2 />}
                        variant="outline"
                        onClick={() => void removeAll(saved, usage)}
                    />
                </CollectionActions>
                <span className={styles.count}>
                    {[t('common.entities.track', { count: saved.length }), formatBytes(usage)].join(SEPARATOR)}
                </span>
            </div>
            <ConnectedTrackList
                tracks={tracks}
                context={SOURCE}
                showCover
                showAlbum
                label={t('library.offline.listLabel')}
            />
        </>
    );
}
