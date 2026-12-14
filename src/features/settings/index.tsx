import { SearchX } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSettingState } from '@/stores/settings';
import { EmptyState, SearchInput, Tabs } from '@/ui';
import { PageHeader } from '@/ui/page/PageHeader';
import { labelId } from './label';
import { SettingGroupView } from './rows/SettingGroupView';
import { filterGroups, normalizeQuery } from './search';
import { TABS } from './sections';
import styles from './Settings.module.css';
import { TAB_IDS, type TabId } from './types';

const isTabId = (value: string): value is TabId => (TAB_IDS as readonly string[]).includes(value);

function SearchResults({ query }: { query: string }) {
    const { t } = useTranslation();
    const results = TABS.map((tab) => ({ tab, groups: filterGroups(tab.groups, query) })).filter(
        ({ groups }) => groups.length > 0
    );
    if (!results.length) {
        return (
            <EmptyState
                icon={<SearchX />}
                title={t('settings.page.noResults')}
                description={t('settings.page.noResultsDescription', { query })}
            />
        );
    }
    return results.map(({ tab, groups }) => (
        <section key={tab.id} className={styles.result} aria-label={t(tab.label)}>
            <h2 className={styles.tabTitle}>{t(tab.label)}</h2>
            {groups.map((group) => (
                <SettingGroupView key={labelId(group.title)} group={group} />
            ))}
        </section>
    ));
}

export default function SettingsPage() {
    const { t } = useTranslation();
    const [stored, setStored] = useSettingState('settingsActiveTab');
    const [query, setQuery] = useState('');
    const active = isTabId(stored) ? stored : 'appearance';
    const normalized = normalizeQuery(query);
    const tab = TABS.find((candidate) => candidate.id === active) ?? TABS[0];
    const tabItems = TABS.map((entry) => ({ value: entry.id, label: t(entry.label) }));

    return (
        <div className={styles.page}>
            <PageHeader title={t('common.nouns.settings')} />
            <div className={styles.controls}>
                <SearchInput
                    aria-label={t('settings.page.search')}
                    placeholder={t('settings.page.search')}
                    value={query}
                    onValueChange={setQuery}
                />
                {!normalized && (
                    <Tabs
                        className={styles.tabs}
                        items={tabItems}
                        value={active}
                        onChange={setStored}
                        label={t('settings.page.sections')}
                    />
                )}
            </div>
            <div className={styles.content}>
                {normalized ? (
                    <SearchResults query={normalized} />
                ) : (
                    tab?.groups.map((group) => <SettingGroupView key={labelId(group.title)} group={group} />)
                )}
            </div>
        </div>
    );
}
