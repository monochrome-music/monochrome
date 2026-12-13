import { useDeferredValue, useState } from 'react';
import type { TrackerArtist } from '@/engine/tracker-types';
import { SectionError, unreleasedPath } from '@/features/shared';
import { CardGridSkeleton, EmptyState, MediaCard, MediaGrid, PageFilter, PageHeader, TextLink } from '@/ui';
import { useTrackerArtists } from './tracker';

function ArtistGrid({ loading, artists, filtered }: { loading: boolean; artists: TrackerArtist[]; filtered: boolean }) {
    if (loading) return <CardGridSkeleton count={12} />;
    if (artists.length === 0) {
        return (
            <EmptyState
                compact
                title={filtered ? 'No artists found matching your search.' : 'No unreleased music data available.'}
            />
        );
    }
    return (
        <MediaGrid>
            {artists.map((artist) => (
                <MediaCard
                    key={artist.sheetId}
                    title={artist.name}
                    subtitle="Unreleased Music"
                    cover={artist.image}
                    href={unreleasedPath(artist.sheetId)}
                />
            ))}
        </MediaGrid>
    );
}

export function TrackerArtists() {
    const { data, error, loading, reload } = useTrackerArtists();
    const [query, setQuery] = useState('');
    const needle = useDeferredValue(query.trim().toLowerCase());
    const artists = (data ?? []).filter((artist) => artist.name.toLowerCase().includes(needle));

    return (
        <>
            <PageHeader
                title="Unreleased Music"
                description={
                    <>
                        Unreleased songs and info provided by{' '}
                        <TextLink href="https://artistgrid.cx" external>
                            ArtistGrid
                        </TextLink>
                        . Consider donating to them.
                    </>
                }
            />
            <PageFilter value={query} onValueChange={setQuery} label="Search artists" />
            {error && !data ? (
                <SectionError error={error} title="Could not load unreleased music" onRetry={reload} />
            ) : (
                <ArtistGrid loading={loading && !data} artists={artists} filtered={needle !== ''} />
            )}
        </>
    );
}
