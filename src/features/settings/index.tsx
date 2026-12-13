import { SearchX } from 'lucide-react';
import { useState } from 'react';
import { useSettingState } from '@/stores/settings';
import { EmptyState, SearchInput, Tabs } from '@/ui';
import { PageHeader } from '@/ui/page/PageHeader';
import { SettingGroupView } from './rows/SettingGroupView';
import { filterGroups, normalizeQuery } from './search';
import { TABS } from './sections';
import styles from './Settings.module.css';
import { TAB_IDS, type TabId } from './types';

const TAB_ITEMS = TABS.map((tab) => ({ value: tab.id, label: tab.label }));

const isTabId = (value: string): value is TabId => (TAB_IDS as readonly string[]).includes(value);

function SearchResults({ query }: { query: string }) {
    const results = TABS.map((tab) => ({ tab, groups: filterGroups(tab.groups, query) })).filter(
        ({ groups }) => groups.length > 0
    );
    if (!results.length) {
        return <EmptyState icon={<SearchX />} title="No settings found" description={`Nothing matches “${query}”.`} />;
    }
    return results.map(({ tab, groups }) => (
        <section key={tab.id} className={styles.result} aria-label={tab.label}>
            <h2 className={styles.tabTitle}>{tab.label}</h2>
            {groups.map((group) => (
                <SettingGroupView key={group.title} group={group} />
            ))}
        </section>
    ));
}

export default function SettingsPage() {
    const [stored, setStored] = useSettingState('settingsActiveTab');
    const [query, setQuery] = useState('');
    const active = isTabId(stored) ? stored : 'appearance';
    const normalized = normalizeQuery(query);
    const tab = TABS.find((candidate) => candidate.id === active) ?? TABS[0];

    return (
        <div className={styles.page}>
            <PageHeader title="Settings" />
            <div className={styles.controls}>
                <SearchInput
                    aria-label="Search settings"
                    placeholder="Search settings"
                    value={query}
                    onValueChange={setQuery}
                />
                {!normalized && (
                    <Tabs
                        className={styles.tabs}
                        items={TAB_ITEMS}
                        value={active}
                        onChange={setStored}
                        label="Settings sections"
                    />
                )}
            </div>
            <div className={styles.content}>
                {normalized ? (
                    <SearchResults query={normalized} />
                ) : (
                    tab?.groups.map((group) => <SettingGroupView key={group.title} group={group} />)
                )}
            </div>
        </div>
    );
}
