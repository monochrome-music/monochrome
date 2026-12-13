import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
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
            <AlbumGrid title="New & Noteworthy" albums={data.newAlbums} />
            {data.tracks.length > 0 && (
                <Section title="Trending Tracks">
                    <ConnectedTrackList
                        tracks={data.tracks}
                        context={{ key: `explore:${genreId}:tracks` }}
                        showCover
                        label="Trending Tracks"
                    />
                </Section>
            )}
            <AlbumGrid title="Trending Albums" albums={data.albums} />
        </>
    );
}

function Genres({ onSelect }: { onSelect: (genre: Genre) => void }) {
    const { data } = useQuery('explore:genres', () => getGenres());
    if (!data?.length) return null;
    return (
        <Section title="Genres">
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
    const [genre, setGenre] = useState<Genre | null>(null);
    if (genre)
        return (
            <>
                <div className={styles.genreHeader}>
                    <Button variant="secondary" icon={<ArrowLeft />} onClick={() => setGenre(null)}>
                        Back
                    </Button>
                    <h2 className={styles.genreTitle}>{genre.name}</h2>
                </div>
                <ExploreSections key={genre.id} genreId={genre.id} emptyText="No content available for this genre." />
            </>
        );
    return (
        <>
            <Genres onSelect={setGenre} />
            <ExploreSections genreId={0} emptyText="No explore content available." />
        </>
    );
}
