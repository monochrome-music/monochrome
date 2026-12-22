import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { albumPlan } from '@/engine/downloads';
import type { AlbumPage } from '@/engine/types';
import { formatDate } from '@/i18n/format';
import { formatDuration, totalDuration, yearOf } from '@/lib/format';
import {
    AlbumMenu,
    ArtistLinks,
    CollectionActions,
    LikeButton,
    openAddToPlaylist,
    usePageAccent,
    usePlayCollection,
} from '@/features/shared';
import { useDownloads } from '@/stores/downloads';
import { ExplicitBadge, PageHeader } from '@/ui';
import styles from './Album.module.css';
import { releaseTypeLabel } from './releaseType';
import { useCovers } from '@/stores/customCovers';

const fullDate = (date: string) =>
    formatDate(date, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

function ReleaseDate({ date }: { date: string | null }) {
    const year = yearOf(date);
    if (!date || !year) return null;
    return (
        <>
            <span className={styles.desktopOnly}>{fullDate(date)}</span>
            <span className={styles.mobileOnly}>{year}</span>
        </>
    );
}

export function AlbumHero({ page }: { page: AlbumPage }) {
    const covers = useCovers();
    const { t } = useTranslation();
    const { album, tracks } = page;
    const playback = usePlayCollection({ key: `album:${album.id}`, artistId: album.artist.id }, () => tracks);
    const artists = album.artists.length ? album.artists : [album.artist];
    usePageAccent(covers.album(album, 80));
    const banner = covers.album(album, 1280);
    const bannerStyle = banner ? ({ '--banner': `url("${banner}")` } as CSSProperties) : undefined;

    return (
        <div className={styles.hero} data-banner={banner ? '' : undefined} style={bannerStyle}>
            <PageHeader
                title={album.title}
                type={
                    <span className={styles.type}>
                        {releaseTypeLabel(album.type)}
                        {album.explicit && <ExplicitBadge />}
                    </span>
                }
                cover={covers.album(album, 640)}
                meta={[
                    <ArtistLinks key="artists" artists={artists} tone="default" />,
                    album.releaseDate && <ReleaseDate key="date" date={album.releaseDate} />,
                    t('common.entities.track', { count: tracks.length }),
                    formatDuration(totalDuration(tracks)),
                ]}
                actions={
                    <CollectionActions
                        playback={playback}
                        playLabel={t('catalog.album.play')}
                        disabled={!tracks.length}
                        onDownload={() =>
                            void useDownloads.getState().downloadCollection(albumPlan(album, tracks), {
                                cover: album.cover,
                            })
                        }
                        onAddToPlaylist={() => openAddToPlaylist(tracks)}
                        like={<LikeButton kind="album" item={album} size="md" variant="ghost" round />}
                        menu={<AlbumMenu album={album} />}
                        menuLabel={t('catalog.moreOptions', { name: album.title })}
                    />
                }
            />
        </div>
    );
}
