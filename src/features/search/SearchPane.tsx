import { Disc3, Mic2, Music, Podcast as PodcastIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { searchPodcasts } from '@/engine/api/podcasts';
import type { Album, Artist, Track } from '@/engine/types';
import { AlbumCard, ArtistCard, ConnectedTrackList, SectionError, useQuery } from '@/features/shared';
import type { MessageKey } from '@/i18n/keys';
import { useCovers } from '@/stores/customCovers';
import { CardGridSkeleton, EmptyState, MediaCard, MediaGrid, TrackListSkeleton } from '@/ui';
import { playFromSearch } from './playFromSearch';

export type SearchTab = 'tracks' | 'albums' | 'artists' | 'podcasts';

interface SearchResultSet {
    tracks: Track[];
    albums: Album[];
    artists: Artist[];
}

interface SearchPaneProps {
    tab: SearchTab;
    query: string;
    results: SearchResultSet | null;
    error: Error | null;
    onRetry: () => void;
}

const EMPTY: Record<SearchTab, { icon: ReactNode; title: MessageKey }> = {
    tracks: { icon: <Music />, title: 'catalog.search.empty.tracks' },
    albums: { icon: <Disc3 />, title: 'catalog.search.empty.albums' },
    artists: { icon: <Mic2 />, title: 'catalog.search.empty.artists' },
    podcasts: { icon: <PodcastIcon />, title: 'catalog.search.empty.podcasts' },
};

function Empty({ tab }: { tab: SearchTab }) {
    const { t } = useTranslation();
    return <EmptyState compact icon={EMPTY[tab].icon} title={t(EMPTY[tab].title)} />;
}

function PodcastResults({ query }: { query: string }) {
    const covers = useCovers();
    const { t } = useTranslation();
    const { data, error, reload } = useQuery(`podcasts:search:${query}`, (signal) => searchPodcasts(query, { signal }));
    if (error) return <SectionError error={error} title={t('catalog.search.failed')} onRetry={reload} />;
    if (!data) return <CardGridSkeleton count={6} round />;
    if (!data.length) return <Empty tab="podcasts" />;
    return (
        <MediaGrid>
            {data.map((podcast) => (
                <MediaCard
                    key={podcast.id}
                    title={podcast.title}
                    subtitle={podcast.author}
                    cover={covers.podcast(podcast)}
                    href={`/podcasts/${podcast.id}`}
                />
            ))}
        </MediaGrid>
    );
}

function CatalogResults({
    tab,
    query,
    results,
}: {
    tab: Exclude<SearchTab, 'podcasts'>;
    query: string;
    results: SearchResultSet;
}) {
    const { t } = useTranslation();
    if (!results[tab].length) return <Empty tab={tab} />;
    switch (tab) {
        case 'tracks':
            return (
                <ConnectedTrackList
                    tracks={results.tracks}
                    context={{ key: `search:${query}` }}
                    playTrack={(track) => void playFromSearch(track)}
                    showCover
                    showAlbum
                    label={t('catalog.search.tracksMatching', { query })}
                />
            );
        case 'albums':
            return (
                <MediaGrid>
                    {results.albums.map((album) => (
                        <AlbumCard key={album.id} album={album} />
                    ))}
                </MediaGrid>
            );
        case 'artists':
            return (
                <MediaGrid>
                    {results.artists.map((artist) => (
                        <ArtistCard key={artist.id} artist={artist} />
                    ))}
                </MediaGrid>
            );
    }
}

export function SearchPane({ tab, query, results, error, onRetry }: SearchPaneProps) {
    const { t } = useTranslation();
    if (tab === 'podcasts') return <PodcastResults query={query} />;
    if (results) return <CatalogResults tab={tab} query={query} results={results} />;
    if (error) return <SectionError error={error} title={t('catalog.search.failed')} onRetry={onRetry} />;
    if (tab === 'tracks') return <TrackListSkeleton count={8} showAlbum />;
    return <CardGridSkeleton count={6} round={tab === 'artists'} />;
}
