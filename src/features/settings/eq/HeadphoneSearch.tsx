import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    fetchAutoEqIndex,
    POPULAR_HEADPHONES,
    searchHeadphones,
    type HeadphoneEntry,
    type HeadphoneType,
} from '@/engine/audio/autoeq-importer';
import type { MessageKey } from '@/i18n/keys';
import { SearchInput, Select, Spinner } from '@/ui';
import styles from './Eq.module.css';

const TYPES: { value: HeadphoneType | 'all'; label: MessageKey }[] = [
    { value: 'all', label: 'settings.eq.headphones.types.all' },
    { value: 'over-ear', label: 'settings.eq.headphones.types.overEar' },
    { value: 'in-ear', label: 'settings.eq.headphones.types.inEar' },
];

const typeLabel = (type: HeadphoneType): MessageKey | undefined => TYPES.find((entry) => entry.value === type)?.label;

interface HeadphoneSearchProps {
    selected: HeadphoneEntry | null;
    loading: boolean;
    onSelect: (entry: HeadphoneEntry) => void;
}

export function HeadphoneSearch({ selected, loading, onSelect }: HeadphoneSearchProps) {
    const { t } = useTranslation();
    const [index, setIndex] = useState<readonly HeadphoneEntry[]>(POPULAR_HEADPHONES);
    const [indexLoading, setIndexLoading] = useState(true);
    const [query, setQuery] = useState('');
    const [type, setType] = useState<HeadphoneType | 'all'>('all');

    useEffect(() => {
        let active = true;
        void fetchAutoEqIndex().then((entries) => {
            if (!active) return;
            setIndex(entries);
            setIndexLoading(false);
        });
        return () => {
            active = false;
        };
    }, []);

    const results = searchHeadphones(query, query ? index : POPULAR_HEADPHONES, type, 50);

    return (
        <div className={styles.search}>
            <div className={styles.toolbar}>
                <SearchInput
                    aria-label={t('settings.eq.headphones.search')}
                    placeholder={
                        indexLoading
                            ? t('settings.eq.headphones.loadingDatabase')
                            : t('settings.eq.headphones.searchCount', { count: index.length })
                    }
                    wrapperClassName={styles.grow}
                    value={query}
                    onValueChange={setQuery}
                />
                <Select
                    aria-label={t('settings.eq.headphones.type')}
                    options={TYPES.map((entry) => ({ value: entry.value, label: t(entry.label) }))}
                    value={type}
                    onValueChange={(next) => setType(next as HeadphoneType | 'all')}
                />
            </div>
            <ul className={styles.results} aria-label={t('settings.eq.headphones.label')}>
                {results.map((entry) => {
                    const label = typeLabel(entry.type);
                    const active = selected?.path === entry.path && selected.fileName === entry.fileName;
                    return (
                        <li key={`${entry.path}/${entry.fileName}`}>
                            <button
                                type="button"
                                className={styles.result}
                                aria-pressed={active}
                                disabled={loading}
                                onClick={() => onSelect(entry)}
                            >
                                <span className={styles.grow}>{entry.name}</span>
                                <span className={styles.meta}>{label ? t(label) : entry.type}</span>
                                {active && loading && <Spinner size="sm" label={t('settings.eq.headphones.loading')} />}
                            </button>
                        </li>
                    );
                })}
                {!results.length && <li className={styles.meta}>{t('settings.eq.headphones.noResults', { query })}</li>}
            </ul>
        </div>
    );
}
