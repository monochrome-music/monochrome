import { Heart, LayoutGrid, LayoutList } from 'lucide-react';
import { likedPlan } from '@/engine/downloads';
import { CollectionActions, ConnectedTrackList, NoMatches, usePlayCollection } from '@/features/shared';
import { formatDuration, totalDuration } from '@/lib/format';
import { getTrackArtists } from '@/lib/track';
import { useDownloads } from '@/stores/downloads';
import { useLibrary } from '@/stores/library';
import { EmptyState, IconButton, TrackListSkeleton } from '@/ui';
import styles from './Library.module.css';
import { LikedTrackGrid } from './LikedTrackGrid';
import { useLikedView } from './likedView';
import { matchQuery } from './matchQuery';

const SOURCE = { key: 'liked-tracks' };

export function LikedTracksTab({ loaded, query }: { loaded: boolean; query: string }) {
    const liked = useLibrary((state) => state.favorites.track);
    const tracks = liked.filter((track) => matchQuery(query, track.title, getTrackArtists(track), track.album?.title));
    const playback = usePlayCollection(SOURCE, () => tracks);
    const [view, setView] = useLikedView();

    if (!loaded) return <TrackListSkeleton count={6} showAlbum />;
    if (!liked.length)
        return (
            <EmptyState
                icon={<Heart />}
                title="No liked tracks yet"
                description="Tap the heart on any track to save it here."
            />
        );
    if (!tracks.length) return <NoMatches />;

    return (
        <>
            <div className={styles.listActions}>
                <CollectionActions
                    playback={playback}
                    playLabel="Play"
                    onDownload={() => void useDownloads.getState().downloadCollection(likedPlan(tracks))}
                />
                <span className={styles.count}>
                    {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} · {formatDuration(totalDuration(tracks))}
                </span>
                <div role="group" aria-label="View" className={styles.viewToggle}>
                    <IconButton
                        label="List view"
                        icon={<LayoutList />}
                        size="sm"
                        active={view === 'list'}
                        aria-pressed={view === 'list'}
                        onClick={() => setView('list')}
                    />
                    <IconButton
                        label="Card view"
                        icon={<LayoutGrid />}
                        size="sm"
                        active={view === 'grid'}
                        aria-pressed={view === 'grid'}
                        onClick={() => setView('grid')}
                    />
                </div>
            </div>
            {view === 'grid' ? (
                <LikedTrackGrid tracks={tracks} source={SOURCE} />
            ) : (
                <ConnectedTrackList tracks={tracks} context={SOURCE} showCover showAlbum label="Liked tracks" />
            )}
        </>
    );
}
