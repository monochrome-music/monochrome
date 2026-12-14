import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'wouter';
import { search } from '@/engine/api/search';
import { filterAlbums, filterArtists, filterTracks } from '@/engine/storage/content-blocking';
import { useQuery } from '@/features/shared';
import { useBlocklistVersion } from '@/features/shared/blocking';
import type { MessageKey } from '@/i18n/keys';
import { PageHeader, Tabs } from '@/ui';
import { albumsFromTracks, artistsFromTracks } from './derive';
import styles from './Search.module.css';
import { SearchPane, type SearchTab } from './SearchPane';

const TABS: { value: SearchTab; label: MessageKey }[] = [
    { value: 'tracks', label: 'common.nouns.tracks' },
    { value: 'albums', label: 'common.nouns.albums' },
    { value: 'artists', label: 'common.nouns.artists' },
    { value: 'podcasts', label: 'catalog.search.podcasts' },
];

const decode = (value: string) => {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
};

export default function SearchPage() {
    const { t } = useTranslation();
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
            <title>{t('catalog.search.documentTitle', { query })}</title>
            <PageHeader title={t('catalog.search.title', { query })} />
            <Tabs
                items={TABS.map((item) => ({ value: item.value, label: t(item.label) }))}
                value={tab}
                onChange={setTab}
                label={t('catalog.search.tabsLabel')}
                className={styles.tabs}
            />
            <SearchPane tab={tab} query={query} results={results} error={found.error} onRetry={found.reload} />
        </>
    );
}
