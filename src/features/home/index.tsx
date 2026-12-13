import { Music } from 'lucide-react';
import { useState } from 'react';
import { useSetting } from '@/stores/settings';
import { EmptyState, Tabs, type TabItem } from '@/ui';
import { EditorsPicks } from './EditorsPicks';
import { Explore } from './Explore';
import { ForYou } from './ForYou';
import styles from './Home.module.css';
import { useHasActivity } from './useUserLibrary';

type HomeTab = 'home' | 'explore' | 'editors-picks';

function HomeFeed() {
    const hasActivity = useHasActivity();
    if (hasActivity === null) return null;
    if (!hasActivity)
        return (
            <EmptyState
                icon={<Music />}
                title="Welcome to Monochrome"
                description="You haven't listened to anything yet. Search for your favorite songs to get started!"
            />
        );
    return <ForYou />;
}

export default function HomePage() {
    const showPicks = useSetting('homeEditorsPicks');
    const [selected, setSelected] = useState<HomeTab>('home');
    const tab = selected === 'editors-picks' && !showPicks ? 'home' : selected;
    const items: TabItem<HomeTab>[] = [
        { value: 'home', label: 'Home' },
        { value: 'explore', label: 'Hot & New' },
        ...(showPicks ? [{ value: 'editors-picks' as const, label: "Editor's Picks" }] : []),
    ];

    return (
        <>
            <Tabs items={items} value={tab} onChange={setSelected} label="Home sections" className={styles.tabs} />
            {tab === 'home' && <HomeFeed />}
            {tab === 'explore' && <Explore />}
            {tab === 'editors-picks' && <EditorsPicks />}
        </>
    );
}
