import { MicVocal, Share2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLayout } from '@/app/layoutStore';
import type { Track } from '@/engine/types';
import {
    CollectionActions,
    downloadTracks,
    LikeButton,
    openAddToPlaylist,
    TrackQualityBadge,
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
import { useCovers } from '@/stores/customCovers';

export function TrackHero({ track }: { track: Track }) {
    const covers = useCovers();
    const { t } = useTranslation();
    const playback = usePlayCollection({ key: `track:${track.id}`, artistId: track.artist.id }, () => [track]);
    const isCurrent = usePlayer((state) => state.track?.id === track.id);
    const year = yearOf(track.album?.releaseDate);
    usePageAccent(covers.track(track, 80));

    const showLyrics = async () => {
        if (!isCurrent) await playback.play();
        useLayout.getState().openSidePanel('lyrics');
    };

    return (
        <PageHeader
            title={trackTitle(track)}
            type={
                <span className={styles.type}>
                    {t('catalog.track.type')}
                    {track.explicit && <ExplicitBadge />}
                    <TrackQualityBadge track={track} />
                </span>
            }
            cover={covers.track(track, 640)}
            backdrop={covers.track(track, 320)}
            meta={[
                <TrackArtistLinks key="artists" track={track} tone="default" />,
                <TrackAlbumLink key="album" track={track} tone="default" />,
                year,
            ]}
            actions={
                <CollectionActions
                    playback={playback}
                    playLabel={t('common.actions.play')}
                    shuffle={false}
                    disabled={track.unavailable}
                    onDownload={() => void downloadTracks([track])}
                    onAddToPlaylist={() => openAddToPlaylist([track])}
                    like={<LikeButton kind="track" item={track} size="md" variant="ghost" round />}
                    menu={<TrackMenu track={track} />}
                    menuLabel={t('catalog.moreOptions', { name: track.title })}
                >
                    <IconButton
                        label={t('common.nouns.lyrics')}
                        icon={<MicVocal />}
                        variant="outline"
                        disabled={track.unavailable}
                        onClick={() => void showLyrics()}
                    />
                    <IconButton
                        label={t('common.actions.share')}
                        icon={<Share2 />}
                        variant="outline"
                        onClick={() => void shareLink(track.title, trackPath(track.id))}
                    />
                </CollectionActions>
            }
        />
    );
}
