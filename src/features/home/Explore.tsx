import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { explore, getGenres, type ExploreResults, type Genre } from '@/engine/api/recommendations/explore';
import { filterAlbums, filterTracks } from '@/engine/storage/content-blocking';
import type { Album } from '@/engine/types';
import { AlbumCard, ConnectedTrackList, SectionError, useQuery } from '@/features/shared';
import { Button, CardGridSkeleton, EmptyState, MediaGrid, Section } from '@/ui';
import styles from './Home.module.css';

function AlbumGrid({ title, albums }: { title: string; albums: Album[] }) {
    if (!albums.length) return null;
    return (
        <Section title={title}>
            <MediaGrid>
                {albums.map((album) => (
                    <AlbumCard key={album.id} album={album} />
                ))}
            </MediaGrid>
        </Section>
    );
}

function ExploreSections({ genreId, emptyText }: { genreId: number; emptyText: string }) {
    const { t } = useTranslation();
    const { data, error, reload } = useQuery(`explore:${genreId}`, async (): Promise<ExploreResults> => {
        const found = await explore(genreId);
        return {
            newAlbums: filterAlbums(found.newAlbums),
            albums: filterAlbums(found.albums),
            tracks: filterTracks(found.tracks),
        };
    });
    if (error) return <SectionError error={error} onRetry={reload} />;
    if (!data) return <CardGridSkeleton count={12} />;
    if (!data.newAlbums.length && !data.tracks.length && !data.albums.length)
        return <EmptyState compact title={emptyText} />;
    return (
        <>
            <AlbumGrid title={t('catalog.home.explore.newAndNoteworthy')} albums={data.newAlbums} />
            {data.tracks.length > 0 && (
                <Section title={t('catalog.home.explore.trendingTracks')}>
                    <ConnectedTrackList
                        tracks={data.tracks}
                        context={{ key: `explore:${genreId}:tracks` }}
                        showCover
                        label={t('catalog.home.explore.trendingTracks')}
                    />
                </Section>
            )}
            <AlbumGrid title={t('catalog.home.explore.trendingAlbums')} albums={data.albums} />
        </>
    );
}

function Genres({ onSelect }: { onSelect: (genre: Genre) => void }) {
    const { t } = useTranslation();
    const { data } = useQuery('explore:genres', () => getGenres());
    if (!data?.length) return null;
    return (
        <Section title={t('catalog.home.explore.genres')}>
            <div className={styles.genres}>
                {data.map((genre) => (
                    <Button key={genre.id} variant="secondary" size="sm" onClick={() => onSelect(genre)}>
                        {genre.name}
                    </Button>
                ))}
            </div>
        </Section>
    );
}

export function Explore() {
    const { t } = useTranslation();
    const [genre, setGenre] = useState<Genre | null>(null);
    if (genre)
        return (
            <>
                <div className={styles.genreHeader}>
                    <Button
                        variant="secondary"
                        icon={<ArrowLeft className="rtl-mirror" />}
                        onClick={() => setGenre(null)}
                    >
                        {t('common.actions.back')}
                    </Button>
                    <h2 className={styles.genreTitle}>{genre.name}</h2>
                </div>
                <ExploreSections key={genre.id} genreId={genre.id} emptyText={t('catalog.home.explore.genreEmpty')} />
            </>
        );
    return (
        <>
            <Genres onSelect={setGenre} />
            <ExploreSections genreId={0} emptyText={t('catalog.home.explore.empty')} />
        </>
    );
}
