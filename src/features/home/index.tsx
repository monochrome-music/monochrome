import { Music } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSetting } from '@/stores/settings';
import { EmptyState, Tabs, type TabItem } from '@/ui';
import { EditorsPicks } from './EditorsPicks';
import { Explore } from './Explore';
import { ForYou } from './ForYou';
import styles from './Home.module.css';
import { useHasActivity } from './useUserLibrary';

type HomeTab = 'home' | 'explore' | 'editors-picks';

function HomeFeed() {
    const { t } = useTranslation();
    const hasActivity = useHasActivity();
    if (hasActivity === null) return null;
    if (!hasActivity)
        return (
            <EmptyState
                icon={<Music />}
                title={t('catalog.home.welcome.title')}
                description={t('catalog.home.welcome.description')}
            />
        );
    return <ForYou />;
}

export default function HomePage() {
    const { t } = useTranslation();
    const showPicks = useSetting('homeEditorsPicks');
    const [selected, setSelected] = useState<HomeTab>('home');
    const tab = selected === 'editors-picks' && !showPicks ? 'home' : selected;
    const items: TabItem<HomeTab>[] = [
        { value: 'home', label: t('common.nouns.home') },
        { value: 'explore', label: t('catalog.home.tabs.explore') },
        ...(showPicks ? [{ value: 'editors-picks' as const, label: t('catalog.home.tabs.editorsPicks') }] : []),
    ];

    return (
        <>
            <Tabs
                items={items}
                value={tab}
                onChange={setSelected}
                label={t('catalog.home.tabs.label')}
                className={styles.tabs}
            />
            {tab === 'home' && <HomeFeed />}
            {tab === 'explore' && <Explore />}
            {tab === 'editors-picks' && <EditorsPicks />}
        </>
    );
}
