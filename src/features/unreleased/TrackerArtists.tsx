import { useDeferredValue, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import type { TrackerArtist } from '@/engine/tracker-types';
import { SectionError, unreleasedPath } from '@/features/shared';
import { CardGridSkeleton, EmptyState, MediaCard, MediaGrid, PageFilter, PageHeader, TextLink } from '@/ui';
import { useTrackerArtists } from './tracker';

function ArtistGrid({ loading, artists, filtered }: { loading: boolean; artists: TrackerArtist[]; filtered: boolean }) {
    const { t } = useTranslation();
    if (loading) return <CardGridSkeleton count={12} />;
    if (artists.length === 0) {
        return (
            <EmptyState
                compact
                title={filtered ? t('catalog.unreleased.noArtistMatches') : t('catalog.unreleased.noData')}
            />
        );
    }
    return (
        <MediaGrid>
            {artists.map((artist) => (
                <MediaCard
                    key={artist.sheetId}
                    title={artist.name}
                    subtitle={t('catalog.unreleased.title')}
                    cover={artist.image}
                    href={unreleasedPath(artist.sheetId)}
                />
            ))}
        </MediaGrid>
    );
}

export function TrackerArtists() {
    const { t } = useTranslation();
    const { data, error, loading, reload } = useTrackerArtists();
    const [query, setQuery] = useState('');
    const needle = useDeferredValue(query.trim().toLowerCase());
    const artists = (data ?? []).filter((artist) => artist.name.toLowerCase().includes(needle));

    return (
        <>
            <PageHeader
                title={t('catalog.unreleased.title')}
                description={
                    <Trans
                        i18nKey="catalog.unreleased.credit"
                        components={{ link: <TextLink href="https://artistgrid.cx" external children={null} /> }}
                    />
                }
            />
            <PageFilter value={query} onValueChange={setQuery} label={t('catalog.unreleased.searchArtists')} />
            {error && !data ? (
                <SectionError error={error} title={t('catalog.unreleased.loadFailed')} onRetry={reload} />
            ) : (
                <ArtistGrid loading={loading && !data} artists={artists} filtered={needle !== ''} />
            )}
        </>
    );
}
