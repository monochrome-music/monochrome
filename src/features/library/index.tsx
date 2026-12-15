import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MessageKey } from '@/i18n/keys';
import { offlineSupported } from '@/engine/offline/files';
import { useLibrary } from '@/stores/library';
import { PageHeader, SearchInput, Tabs, type TabItem } from '@/ui';
import { AlbumsTab } from './AlbumsTab';
import { FavoritesTab } from './FavoritesTab';
import styles from './Library.module.css';
import { LikedTracksTab } from './LikedTracksTab';
import { LocalFilesTab } from './LocalFilesTab';
import { MyPlaylists } from './MyPlaylists';
import { OfflineTab } from './OfflineTab';

type Tab = 'tracks' | 'albums' | 'artists' | 'playlists' | 'local' | 'offline';

const TABS: { value: Tab; label: MessageKey }[] = [
    { value: 'tracks', label: 'library.tabs.likedTracks' },
    { value: 'albums', label: 'common.nouns.albums' },
    { value: 'artists', label: 'common.nouns.artists' },
    { value: 'playlists', label: 'common.nouns.playlists' },
    { value: 'local', label: 'library.tabs.localFiles' },
    ...(offlineSupported ? [{ value: 'offline' as const, label: 'library.tabs.downloaded' as const }] : []),
];

function LibraryTabBody({ tab, loaded, query }: { tab: Tab; loaded: boolean; query: string }) {
    if (tab === 'albums') return <AlbumsTab loaded={loaded} query={query} />;
    if (tab === 'tracks') return <LikedTracksTab loaded={loaded} query={query} />;
    if (tab === 'local') return <LocalFilesTab query={query} />;
    if (tab === 'offline') return <OfflineTab query={query} />;
    return <FavoritesTab kind={tab} loaded={loaded} query={query} />;
}

export default function LibraryPage() {
    const { t } = useTranslation();
    const [tab, setTab] = useState<Tab>('tracks');
    const [query, setQuery] = useState('');
    const loaded = useLibrary((state) => state.loaded);
    const tabs: TabItem<Tab>[] = TABS.map((item) => ({ value: item.value, label: t(item.label) }));

    return (
        <>
            <PageHeader title={t('common.nouns.library')} />
            <MyPlaylists loaded={loaded} />
            <div className={styles.toolbar}>
                <Tabs items={tabs} value={tab} onChange={setTab} label={t('library.page.sections')} />
                <SearchInput
                    wrapperClassName={styles.filter}
                    value={query}
                    onValueChange={setQuery}
                    placeholder={t('library.page.filter')}
                    aria-label={t('library.page.filter')}
                />
            </div>
            <LibraryTabBody tab={tab} loaded={loaded} query={query} />
        </>
    );
}
