import { useState } from 'react';
import { offlineSupported } from '@/engine/offline/files';
import { useLibrary } from '@/stores/library';
import { PageHeader, SearchInput, Tabs, type TabItem } from '@/ui';
import { FavoritesTab } from './FavoritesTab';
import styles from './Library.module.css';
import { LikedTracksTab } from './LikedTracksTab';
import { LocalFilesTab } from './LocalFilesTab';
import { MyPlaylists } from './MyPlaylists';
import { OfflineTab } from './OfflineTab';

type Tab = 'tracks' | 'albums' | 'artists' | 'playlists' | 'local' | 'offline';

const TABS: TabItem<Tab>[] = [
    { value: 'tracks', label: 'Liked Tracks' },
    { value: 'albums', label: 'Albums' },
    { value: 'artists', label: 'Artists' },
    { value: 'playlists', label: 'Playlists' },
    { value: 'local', label: 'Local Files' },
    ...(offlineSupported ? [{ value: 'offline' as const, label: 'Downloaded' }] : []),
];

function LibraryTabBody({ tab, loaded, query }: { tab: Tab; loaded: boolean; query: string }) {
    if (tab === 'tracks') return <LikedTracksTab loaded={loaded} query={query} />;
    if (tab === 'local') return <LocalFilesTab query={query} />;
    if (tab === 'offline') return <OfflineTab query={query} />;
    return <FavoritesTab kind={tab} loaded={loaded} query={query} />;
}

export default function LibraryPage() {
    const [tab, setTab] = useState<Tab>('tracks');
    const [query, setQuery] = useState('');
    const loaded = useLibrary((state) => state.loaded);

    return (
        <>
            <PageHeader title="Library" />
            <MyPlaylists loaded={loaded} />
            <div className={styles.toolbar}>
                <Tabs items={TABS} value={tab} onChange={setTab} label="Library sections" />
                <SearchInput
                    wrapperClassName={styles.filter}
                    value={query}
                    onValueChange={setQuery}
                    placeholder="Filter library"
                    aria-label="Filter library"
                />
            </div>
            <LibraryTabBody tab={tab} loaded={loaded} query={query} />
        </>
    );
}
