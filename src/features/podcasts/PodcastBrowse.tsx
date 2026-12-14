import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getTrendingPodcasts, searchPodcasts } from '@/engine/api/podcasts';
import type { Podcast } from '@/engine/types';
import { podcastPath, SectionError, useQuery, type QueryResult } from '@/features/shared';
import { CardGridSkeleton, EmptyState, MediaCard, MediaGrid, PageFilter, PageHeader, Section } from '@/ui';

const SEPARATOR = ' • ';

export function PodcastBrowse() {
    const { t } = useTranslation();
    const [input, setInput] = useState('');
    const [query, setQuery] = useState('');
    const trending = useQuery('podcasts:trending', (signal) => getTrendingPodcasts({ max: 24, signal }));
    const search = useQuery(query ? `podcasts:search:${query}` : null, (signal) =>
        searchPodcasts(query, { max: 20, signal })
    );
    const result = query ? search : trending;

    const onValueChange = (value: string) => {
        setInput(value);
        if (!value.trim()) setQuery('');
    };

    return (
        <>
            <PageHeader title={t('catalog.podcasts.browse')} />
            <PageFilter
                value={input}
                onValueChange={onValueChange}
                onSubmit={(value) => setQuery(value.trim())}
                label={t('catalog.podcasts.search')}
            />
            <Section title={query ? t('catalog.podcasts.resultsFor', { query }) : t('catalog.podcasts.trending')}>
                <BrowseResults query={query} result={result} />
            </Section>
        </>
    );
}

function BrowseResults({ query, result }: { query: string; result: QueryResult<Podcast[]> }) {
    const { t } = useTranslation();
    if (result.error && !result.data) {
        return (
            <SectionError
                error={result.error}
                title={query ? t('catalog.podcasts.searchFailed') : t('catalog.podcasts.trendingFailed')}
                onRetry={result.reload}
            />
        );
    }
    if (!result.data) return <CardGridSkeleton count={12} />;
    if (result.data.length === 0) {
        return (
            <EmptyState compact title={query ? t('catalog.podcasts.noResults') : t('catalog.podcasts.noTrending')} />
        );
    }
    return <PodcastGrid podcasts={result.data} />;
}

function PodcastGrid({ podcasts }: { podcasts: readonly Podcast[] }) {
    const { t } = useTranslation();
    return (
        <MediaGrid>
            {podcasts.map((podcast) => (
                <MediaCard
                    key={podcast.id}
                    title={podcast.title || t('catalog.podcasts.unknown')}
                    subtitle={[
                        podcast.author,
                        podcast.episodeCount ? t('catalog.podcasts.episodeCount', { count: podcast.episodeCount }) : '',
                    ]
                        .filter(Boolean)
                        .join(SEPARATOR)}
                    cover={podcast.image}
                    href={podcastPath(podcast.id)}
                />
            ))}
        </MediaGrid>
    );
}
