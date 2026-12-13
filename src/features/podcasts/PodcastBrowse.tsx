import { useState } from 'react';
import { getTrendingPodcasts, searchPodcasts } from '@/engine/api/podcasts';
import type { Podcast } from '@/engine/types';
import { podcastPath, SectionError, useQuery, type QueryResult } from '@/features/shared';
import { CardGridSkeleton, EmptyState, MediaCard, MediaGrid, PageFilter, PageHeader, Section } from '@/ui';

export function PodcastBrowse() {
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
            <PageHeader title="Browse Podcasts" />
            <PageFilter
                value={input}
                onValueChange={onValueChange}
                onSubmit={(value) => setQuery(value.trim())}
                label="Search podcasts"
            />
            <Section title={query ? `Results for “${query}”` : 'Trending'}>
                <BrowseResults query={query} result={result} />
            </Section>
        </>
    );
}

function BrowseResults({ query, result }: { query: string; result: QueryResult<Podcast[]> }) {
    if (result.error && !result.data) {
        return (
            <SectionError
                error={result.error}
                title={query ? 'Failed to search podcasts' : 'Failed to load trending podcasts'}
                onRetry={result.reload}
            />
        );
    }
    if (!result.data) return <CardGridSkeleton count={12} />;
    if (result.data.length === 0) {
        return <EmptyState compact title={query ? 'No podcasts found.' : 'No trending podcasts found.'} />;
    }
    return <PodcastGrid podcasts={result.data} />;
}

function PodcastGrid({ podcasts }: { podcasts: readonly Podcast[] }) {
    return (
        <MediaGrid>
            {podcasts.map((podcast) => (
                <MediaCard
                    key={podcast.id}
                    title={podcast.title || 'Unknown Podcast'}
                    subtitle={[podcast.author, podcast.episodeCount ? `${podcast.episodeCount} episodes` : '']
                        .filter(Boolean)
                        .join(' • ')}
                    cover={podcast.image}
                    href={podcastPath(podcast.id)}
                />
            ))}
        </MediaGrid>
    );
}
