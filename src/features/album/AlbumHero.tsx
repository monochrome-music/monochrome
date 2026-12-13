import type { CSSProperties } from 'react';
import { albumPlan } from '@/engine/downloads';
import type { AlbumPage } from '@/engine/types';
import { formatDuration, totalDuration, yearOf } from '@/lib/format';
import {
    AlbumMenu,
    ArtistLinks,
    CollectionActions,
    coverSrc,
    LikeButton,
    openAddToPlaylist,
    usePageAccent,
    usePlayCollection,
} from '@/features/shared';
import { useDownloads } from '@/stores/downloads';
import { ExplicitBadge, PageHeader } from '@/ui';
import styles from './Album.module.css';

const TYPE_LABELS: Record<string, string> = { ALBUM: 'Album', EP: 'EP', SINGLE: 'Single', COMPILATION: 'Compilation' };

const fullDate = (date: string) =>
    new Date(date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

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
    const { album, tracks } = page;
    const playback = usePlayCollection({ key: `album:${album.id}`, artistId: album.artist.id }, () => tracks);
    const artists = album.artists.length ? album.artists : [album.artist];
    usePageAccent(coverSrc(album.cover, 80));
    const banner = coverSrc(album.cover, 1280);
    const bannerStyle = banner ? ({ '--banner': `url("${banner}")` } as CSSProperties) : undefined;

    return (
        <div className={styles.hero} data-banner={banner ? '' : undefined} style={bannerStyle}>
            <PageHeader
                title={album.title}
                type={
                    <span className={styles.type}>
                        {TYPE_LABELS[album.type] ?? album.type}
                        {album.explicit && <ExplicitBadge />}
                    </span>
                }
                cover={coverSrc(album.cover, 640)}
                meta={[
                    <ArtistLinks key="artists" artists={artists} tone="default" />,
                    album.releaseDate && <ReleaseDate key="date" date={album.releaseDate} />,
                    `${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'}`,
                    formatDuration(totalDuration(tracks)),
                ]}
                actions={
                    <CollectionActions
                        playback={playback}
                        playLabel="Play Album"
                        disabled={!tracks.length}
                        onDownload={() =>
                            void useDownloads.getState().downloadCollection(albumPlan(album, tracks), {
                                cover: album.cover,
                            })
                        }
                        onAddToPlaylist={() => openAddToPlaylist(tracks)}
                        like={<LikeButton kind="album" item={album} size="md" variant="ghost" round />}
                        menu={<AlbumMenu album={album} />}
                        menuLabel={`More options for ${album.title}`}
                    />
                }
            />
        </div>
    );
}
