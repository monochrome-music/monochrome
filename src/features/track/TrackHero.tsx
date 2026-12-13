import { MicVocal, Share2 } from 'lucide-react';
import { useLayout } from '@/app/layoutStore';
import type { Track } from '@/engine/types';
import {
    CollectionActions,
    coverSrc,
    downloadTracks,
    LikeButton,
    openAddToPlaylist,
    QualityBadge,
    shareLink,
    TrackAlbumLink,
    TrackArtistLinks,
    TrackMenu,
    trackPath,
    trackTitle,
    usePageAccent,
    usePlayCollection,
} from '@/features/shared';
import { yearOf } from '@/lib/format';
import { usePlayer } from '@/stores/player';
import { ExplicitBadge, IconButton, PageHeader } from '@/ui';
import styles from './Track.module.css';

export function TrackHero({ track }: { track: Track }) {
    const playback = usePlayCollection({ key: `track:${track.id}`, artistId: track.artist.id }, () => [track]);
    const isCurrent = usePlayer((state) => state.track?.id === track.id);
    const year = yearOf(track.album?.releaseDate);
    usePageAccent(coverSrc(track.album?.cover, 80));

    const showLyrics = async () => {
        if (!isCurrent) await playback.play();
        useLayout.getState().openSidePanel('lyrics');
    };

    return (
        <PageHeader
            title={trackTitle(track)}
            type={
                <span className={styles.type}>
                    Song
                    {track.explicit && <ExplicitBadge />}
                    <QualityBadge quality={track.audioQuality} />
                </span>
            }
            cover={coverSrc(track.album?.cover, 640)}
            backdrop={coverSrc(track.album?.cover, 320)}
            meta={[
                <TrackArtistLinks key="artists" track={track} tone="default" />,
                <TrackAlbumLink key="album" track={track} tone="default" />,
                year,
            ]}
            actions={
                <CollectionActions
                    playback={playback}
                    playLabel="Play"
                    shuffle={false}
                    disabled={track.unavailable}
                    onDownload={() => void downloadTracks([track])}
                    onAddToPlaylist={() => openAddToPlaylist([track])}
                    like={<LikeButton kind="track" item={track} size="md" variant="ghost" round />}
                    menu={<TrackMenu track={track} />}
                    menuLabel={`More options for ${track.title}`}
                >
                    <IconButton
                        label="Lyrics"
                        icon={<MicVocal />}
                        variant="outline"
                        disabled={track.unavailable}
                        onClick={() => void showLyrics()}
                    />
                    <IconButton
                        label="Share"
                        icon={<Share2 />}
                        variant="outline"
                        onClick={() => void shareLink(track.title, trackPath(track.id))}
                    />
                </CollectionActions>
            }
        />
    );
}
