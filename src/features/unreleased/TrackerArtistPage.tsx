import { Shuffle } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Track } from '@/engine/types';
import { ConnectedTrackList, LoadError, playTracksFrom } from '@/features/shared';
import { Button, EmptyState, MediaGrid, PageFilter, PageHeader, PageSkeleton, Section } from '@/ui';
import { EraCard } from './EraCard';
import { availableTracks, useTrackerProject } from './tracker';

function SearchResults({ sheetId, needle, results }: { sheetId: string; needle: string; results: Track[] }) {
    const { t } = useTranslation();
    return (
        <Section title={t('catalog.unreleased.searchResults', { count: results.length })}>
            {results.length ? (
                <ConnectedTrackList
                    tracks={results}
                    context={{ key: `tracker:${sheetId}:search:${needle}` }}
                    showCover
                    label={t('catalog.unreleased.searchResultsLabel')}
                />
            ) : (
                <EmptyState compact title={t('catalog.unreleased.noSongs')} />
            )}
        </Section>
    );
}

export function TrackerArtistPage({ sheetId }: { sheetId: string }) {
    const { t } = useTranslation();
    const { data, error, reload } = useTrackerProject(sheetId);
    const [query, setQuery] = useState('');
    const needle = useDeferredValue(query.trim().toLowerCase());

    if (error && !data) return <LoadError error={error} what={t('common.nouns.artist')} onRetry={reload} />;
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
                type={t('catalog.unreleased.artist')}
                cover={data.artist.image}
                round
                meta={[t('catalog.unreleased.projectCount', { count: eras.length })]}
                actions={
                    <Button variant="primary" pill icon={<Shuffle />} onClick={shuffle} disabled={!playable.length}>
                        {t('catalog.unreleased.shufflePlay')}
                    </Button>
                }
            />
            <PageFilter value={query} onValueChange={setQuery} label={t('catalog.unreleased.searchSongs')} />
            {needle ? (
                <SearchResults sheetId={sheetId} needle={needle} results={results} />
            ) : (
                <Section title={t('catalog.unreleased.projects')}>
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
