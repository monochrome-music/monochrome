import { useState } from 'react';
import { useParams } from 'wouter';
import { search } from '@/engine/api/search';
import { filterAlbums, filterArtists, filterTracks } from '@/engine/storage/content-blocking';
import { useQuery } from '@/features/shared';
import { useBlocklistVersion } from '@/features/shared/blocking';
import { PageHeader, Tabs } from '@/ui';
import { albumsFromTracks, artistsFromTracks } from './derive';
import styles from './Search.module.css';
import { SearchPane, type SearchTab } from './SearchPane';

const TABS: { value: SearchTab; label: string }[] = [
    { value: 'tracks', label: 'Tracks' },
    { value: 'albums', label: 'Albums' },
    { value: 'artists', label: 'Artists' },
    { value: 'podcasts', label: 'Podcasts' },
];

const decode = (value: string) => {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
};

export default function SearchPage() {
    const { query: raw = '' } = useParams<{ query: string }>();
    const query = decode(raw).trim();
    const [tab, setTab] = useState<SearchTab>('tracks');
    useBlocklistVersion();
    const found = useQuery(query ? `search:${query.toLowerCase()}` : null, (signal) => search(query, { signal }));

    const results = found.data
        ? {
              tracks: filterTracks([...found.data.tracks]),
              albums: filterAlbums(
                  found.data.albums.length ? [...found.data.albums] : albumsFromTracks(found.data.tracks)
              ),
              artists: filterArtists(
                  found.data.artists.length ? [...found.data.artists] : artistsFromTracks(found.data.tracks)
              ),
          }
        : null;

    return (
        <>
            <title>{`Search: ${query}`}</title>
            <PageHeader title={`Search Results for "${query}"`} />
            <Tabs items={TABS} value={tab} onChange={setTab} label="Search result types" className={styles.tabs} />
            <SearchPane tab={tab} query={query} results={results} error={found.error} onRetry={found.reload} />
        </>
    );
}
