import { Shuffle } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import type { Track } from '@/engine/types';
import { ConnectedTrackList, LoadError, playTracksFrom } from '@/features/shared';
import { Button, EmptyState, MediaGrid, PageFilter, PageHeader, PageSkeleton, Section } from '@/ui';
import { EraCard } from './EraCard';
import { availableTracks, useTrackerProject } from './tracker';

function SearchResults({ sheetId, needle, results }: { sheetId: string; needle: string; results: Track[] }) {
    return (
        <Section title={`Search Results (${results.length} song${results.length === 1 ? '' : 's'})`}>
            {results.length ? (
                <ConnectedTrackList
                    tracks={results}
                    context={{ key: `tracker:${sheetId}:search:${needle}` }}
                    showCover
                    label="Search results"
                />
            ) : (
                <EmptyState compact title="No songs found." />
            )}
        </Section>
    );
}

export function TrackerArtistPage({ sheetId }: { sheetId: string }) {
    const { data, error, reload } = useTrackerProject(sheetId);
    const [query, setQuery] = useState('');
    const needle = useDeferredValue(query.trim().toLowerCase());

    if (error && !data) return <LoadError error={error} what="Artist" onRetry={reload} />;
    if (!data) return <PageSkeleton round body="cards" />;

    const eras = data.eras.filter((era) => era.tracks.length > 0);
    const allTracks = eras.flatMap((era) => era.tracks);
    const results = needle
        ? allTracks.filter(
              (track) => track.title.toLowerCase().includes(needle) || track.album?.title.toLowerCase().includes(needle)
          )
        : [];
    const playable = availableTracks(allTracks);
    const shuffle = () => void playTracksFrom(playable, 0, { key: `tracker:${sheetId}` }, true);

    return (
        <>
            <PageHeader
                title={data.artist.name}
                type="Unreleased Artist"
                cover={data.artist.image}
                round
                meta={[`${eras.length} unreleased project${eras.length === 1 ? '' : 's'}`]}
                actions={
                    <Button variant="primary" pill icon={<Shuffle />} onClick={shuffle} disabled={!playable.length}>
                        Shuffle Play
                    </Button>
                }
            />
            <PageFilter value={query} onValueChange={setQuery} label="Search all unreleased songs" />
            {needle ? (
                <SearchResults sheetId={sheetId} needle={needle} results={results} />
            ) : (
                <Section title="Projects">
                    <MediaGrid>
                        {eras.map((era) => (
                            <EraCard key={era.name} sheetId={sheetId} era={era} fallbackCover={data.artist.image} />
                        ))}
                    </MediaGrid>
                </Section>
            )}
        </>
    );
}
