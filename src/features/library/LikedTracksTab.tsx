import { Heart, LayoutGrid, LayoutList } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { likedPlan } from '@/engine/downloads';
import { CollectionActions, ConnectedTrackList, NoMatches, usePlayCollection } from '@/features/shared';
import { formatDuration, totalDuration } from '@/lib/format';
import { getTrackArtists } from '@/lib/track';
import { useDownloads } from '@/stores/downloads';
import { useLibrary } from '@/stores/library';
import { EmptyState, ToggleGroup, TrackListSkeleton } from '@/ui';
import styles from './Library.module.css';
import { LikedTrackGrid } from './LikedTrackGrid';
import { useLikedView } from './likedView';
import { matchQuery } from './matchQuery';

const SEPARATOR = ' · ';

const SOURCE = { key: 'liked-tracks' };

export function LikedTracksTab({ loaded, query }: { loaded: boolean; query: string }) {
    const { t } = useTranslation();
    const liked = useLibrary((state) => state.favorites.track);
    const tracks = liked.filter((track) => matchQuery(query, track.title, getTrackArtists(track), track.album?.title));
    const playback = usePlayCollection(SOURCE, () => tracks);
    const [view, setView] = useLikedView();

    if (!loaded) return <TrackListSkeleton count={6} showAlbum />;
    if (!liked.length)
        return (
            <EmptyState
                icon={<Heart />}
                title={t('library.liked.empty.title')}
                description={t('library.liked.empty.description')}
            />
        );
    if (!tracks.length) return <NoMatches />;

    return (
        <>
            <div className={styles.listActions}>
                <CollectionActions
                    playback={playback}
                    playLabel={t('common.actions.play')}
                    onDownload={() => void useDownloads.getState().downloadCollection(likedPlan(tracks))}
                />
                <span className={styles.count}>
                    {[t('common.entities.track', { count: tracks.length }), formatDuration(totalDuration(tracks))].join(
                        SEPARATOR
                    )}
                </span>
                <ToggleGroup
                    label={t('library.liked.view')}
                    size="sm"
                    value={view}
                    onChange={setView}
                    className={styles.viewToggle}
                    items={[
                        { value: 'list', label: t('library.liked.listView'), icon: <LayoutList /> },
                        { value: 'grid', label: t('library.liked.cardView'), icon: <LayoutGrid /> },
                    ]}
                />
            </div>
            {view === 'grid' ? (
                <LikedTrackGrid tracks={tracks} source={SOURCE} />
            ) : (
                <ConnectedTrackList
                    tracks={tracks}
                    context={SOURCE}
                    showCover
                    showAlbum
                    label={t('library.liked.listLabel')}
                />
            )}
        </>
    );
}
