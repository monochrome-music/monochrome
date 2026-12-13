import { Disc3, Mic2, Music, Podcast as PodcastIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { searchPodcasts } from '@/engine/api/podcasts';
import type { Album, Artist, Track } from '@/engine/types';
import { AlbumCard, ArtistCard, ConnectedTrackList, SectionError, useQuery } from '@/features/shared';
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

const EMPTY: Record<SearchTab, { icon: ReactNode; title: string }> = {
    tracks: { icon: <Music />, title: 'No tracks found.' },
    albums: { icon: <Disc3 />, title: 'No albums found.' },
    artists: { icon: <Mic2 />, title: 'No artists found.' },
    podcasts: { icon: <PodcastIcon />, title: 'No podcasts found.' },
};

const Empty = ({ tab }: { tab: SearchTab }) => <EmptyState compact {...EMPTY[tab]} />;

function PodcastResults({ query }: { query: string }) {
    const { data, error, reload } = useQuery(`podcasts:search:${query}`, (signal) => searchPodcasts(query, { signal }));
    if (error) return <SectionError error={error} title="Search failed" onRetry={reload} />;
    if (!data) return <CardGridSkeleton count={6} round />;
    if (!data.length) return <Empty tab="podcasts" />;
    return (
        <MediaGrid>
            {data.map((podcast) => (
                <MediaCard
                    key={podcast.id}
                    title={podcast.title}
                    subtitle={podcast.author}
                    cover={podcast.image}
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
                    label={`Tracks matching ${query}`}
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
    if (tab === 'podcasts') return <PodcastResults query={query} />;
    if (results) return <CatalogResults tab={tab} query={query} results={results} />;
    if (error) return <SectionError error={error} title="Search failed" onRetry={onRetry} />;
    if (tab === 'tracks') return <TrackListSkeleton count={8} showAlbum />;
    return <CardGridSkeleton count={6} round={tab === 'artists'} />;
}
