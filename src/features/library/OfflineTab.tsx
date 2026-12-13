import { HardDriveDownload, Trash2 } from 'lucide-react';
import { removeOffline } from '@/engine/offline/library';
import type { Track } from '@/engine/types';
import { CollectionActions, ConnectedTrackList, NoMatches, usePlayCollection } from '@/features/shared';
import { formatBytes } from '@/lib/format';
import { getTrackArtists } from '@/lib/track';
import { useOffline } from '@/stores/offline';
import { confirm, EmptyState, IconButton } from '@/ui';
import styles from './Library.module.css';
import { matchQuery } from './matchQuery';

const SOURCE = { key: 'offline-tracks' };

const countLabel = (count: number) => `${count} ${count === 1 ? 'track' : 'tracks'}`;

const removeAll = async (tracks: readonly Track[], usage: number) => {
    const ok = await confirm({
        title: 'Remove downloads?',
        description: `Remove all ${countLabel(tracks.length)} (${formatBytes(usage)}) from this device?`,
        confirmLabel: 'Remove',
        danger: true,
    });
    if (ok) await removeOffline(tracks.map((track) => track.id));
};

export function OfflineTab({ query }: { query: string }) {
    const saved = useOffline((state) => state.tracks);
    const usage = useOffline((state) => state.usage);
    const tracks = saved.filter((track) => matchQuery(query, track.title, getTrackArtists(track), track.album?.title));
    const playback = usePlayCollection(SOURCE, () => tracks);

    if (!saved.length)
        return (
            <EmptyState
                icon={<HardDriveDownload />}
                title="No downloads yet"
                description="Right-click a track, album or playlist and choose Download for offline."
            />
        );
    if (!tracks.length) return <NoMatches />;

    return (
        <>
            <div className={styles.listActions}>
                <CollectionActions playback={playback} playLabel="Play">
                    <IconButton
                        label="Remove all downloads"
                        icon={<Trash2 />}
                        variant="outline"
                        onClick={() => void removeAll(saved, usage)}
                    />
                </CollectionActions>
                <span className={styles.count}>
                    {countLabel(saved.length)} · {formatBytes(usage)}
                </span>
            </div>
            <ConnectedTrackList tracks={tracks} context={SOURCE} showCover showAlbum label="Downloaded tracks" />
        </>
    );
}
