import { useTranslation } from 'react-i18next';
import { useLayout } from '@/app/layoutStore';
import type { Track } from '@/engine/types';
import { TrackAlbumLink, TrackArtistLinks, trackLinkPath, trackTitle } from '@/features/shared';
import { useCatalogNavigate } from '@/features/shared/catalogLinks';
import type { MessageKey } from '@/i18n/keys';
import { useSetting } from '@/stores/settings';
import { Cover, Marquee, TextLink } from '@/ui';
import { useNowPlaying } from './nowPlayingStore';
import { PlayingQualityBadge } from './TrackBadges';
import styles from './TrackInfo.module.css';
import { useCovers } from '@/stores/customCovers';

const coverLabel = (mode: string): MessageKey =>
    mode === 'lyrics'
        ? 'player.coverAction.toggleLyrics'
        : mode === 'cover'
          ? 'player.coverAction.openNowPlaying'
          : 'common.actions.goToAlbum';

export function TrackInfo({ track }: { track: Track }) {
    const covers = useCovers();
    const { t } = useTranslation();
    const mode = useSetting('nowPlayingMode');
    const openCatalog = useCatalogNavigate();
    const onCoverClick = () => {
        if (mode === 'lyrics') return useLayout.getState().toggleSidePanel('lyrics');
        if (mode === 'cover') return useNowPlaying.getState().setOpen(true);
        if (track.album?.id) openCatalog(track, 'album', track.album.id);
    };
    const title = trackTitle(track);
    const href = trackLinkPath(track);
    return (
        <div className={styles.info}>
            <button type="button" className={styles.cover} aria-label={t(coverLabel(mode))} onClick={onCoverClick}>
                <Cover src={covers.track(track, 160)} size="fill" eager />
            </button>
            <div className={styles.text}>
                <div className={styles.titleLine}>
                    {href ? (
                        <TextLink href={href} className={styles.title}>
                            <Marquee>{title}</Marquee>
                        </TextLink>
                    ) : (
                        <span className={styles.title}>
                            <Marquee>{title}</Marquee>
                        </span>
                    )}
                    <PlayingQualityBadge track={track} />
                </div>
                <TrackAlbumLink track={track} className={styles.album} />
                <TrackArtistLinks track={track} className={styles.artists} />
            </div>
        </div>
    );
}
