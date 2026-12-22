import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    episodeToTrack,
    getPodcastGenres,
    getTopPodcasts,
    searchEpisodes,
    searchPodcasts,
} from '@/engine/api/podcasts';
import type { Podcast } from '@/engine/types';
import { podcastPath, SectionError, useQuery, type QueryResult } from '@/features/shared';
import { useCovers } from '@/stores/customCovers';
import {
    CardGridSkeleton,
    EmptyState,
    MediaCard,
    MediaGrid,
    PageFilter,
    PageHeader,
    Section,
    Tabs,
    TrackListSkeleton,
} from '@/ui';
import { EpisodeList } from './EpisodeList';

const SEPARATOR = ' • ';

export function PodcastBrowse() {
    const { t } = useTranslation();
    const [input, setInput] = useState('');
    const [query, setQuery] = useState('');
    const [genre, setGenre] = useState('all');
    const genres = useQuery('podcasts:genres', (signal) => getPodcastGenres({ signal }));
    const top = useQuery(`podcasts:top:${genre}`, (signal) =>
        getTopPodcasts({ max: 60, genre: genre === 'all' ? null : Number(genre), signal })
    );
    const search = useQuery(query ? `podcasts:search:${query}` : null, (signal) =>
        searchPodcasts(query, { max: 40, signal })
    );
    const result = query ? search : top;
    const genreItems = [
        { value: 'all', label: t('catalog.podcasts.allGenres') },
        ...(genres.data ?? []).map((item) => ({ value: String(item.id), label: item.name })),
    ];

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
            {!query && genreItems.length > 1 && (
                <Tabs
                    items={genreItems}
                    value={genre}
                    onChange={setGenre}
                    label={t('catalog.podcasts.genres')}
                    variant="pill"
                />
            )}
            <Section title={query ? t('catalog.podcasts.resultsFor', { query }) : t('catalog.podcasts.topShows')}>
                <BrowseResults query={query} result={result} />
            </Section>
            {query && <EpisodeResults query={query} />}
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

function EpisodeResults({ query }: { query: string }) {
    const { t } = useTranslation();
    const result = useQuery(`podcasts:episodes:${query}`, (signal) => searchEpisodes(query, { max: 30, signal }));
    const episodes = result.data ?? [];
    const tracks = episodes.map((episode) => episodeToTrack(episode));
    return (
        <Section title={t('catalog.podcasts.episodes')}>
            {result.error && !result.data ? (
                <SectionError error={result.error} title={t('catalog.podcasts.searchFailed')} onRetry={result.reload} />
            ) : !result.data ? (
                <TrackListSkeleton />
            ) : episodes.length ? (
                <EpisodeList podcastId={`search:${query}`} episodes={episodes} tracks={tracks} />
            ) : (
                <EmptyState compact title={t('catalog.podcasts.noEpisodes')} />
            )}
        </Section>
    );
}

function PodcastGrid({ podcasts }: { podcasts: readonly Podcast[] }) {
    const covers = useCovers();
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
                    cover={covers.podcast(podcast)}
                    href={podcastPath(podcast.id)}
                />
            ))}
        </MediaGrid>
    );
}
