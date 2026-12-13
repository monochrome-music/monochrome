import { useEffect, useState } from 'react';
import {
    fetchAutoEqIndex,
    POPULAR_HEADPHONES,
    searchHeadphones,
    type HeadphoneEntry,
    type HeadphoneType,
} from '@/engine/audio/autoeq-importer';
import { SearchInput, Select, Spinner } from '@/ui';
import styles from './Eq.module.css';

const TYPES: { value: HeadphoneType | 'all'; label: string }[] = [
    { value: 'all', label: 'All types' },
    { value: 'over-ear', label: 'Over-ear' },
    { value: 'in-ear', label: 'In-ear' },
];

interface HeadphoneSearchProps {
    selected: HeadphoneEntry | null;
    loading: boolean;
    onSelect: (entry: HeadphoneEntry) => void;
}

export function HeadphoneSearch({ selected, loading, onSelect }: HeadphoneSearchProps) {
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
                    aria-label="Search headphones"
                    placeholder={indexLoading ? 'Loading headphone database…' : `Search ${index.length} headphones`}
                    wrapperClassName={styles.grow}
                    value={query}
                    onValueChange={setQuery}
                />
                <Select
                    aria-label="Headphone type"
                    options={TYPES}
                    value={type}
                    onValueChange={(next) => setType(next as HeadphoneType | 'all')}
                />
            </div>
            <ul className={styles.results} aria-label="Headphones">
                {results.map((entry) => {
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
                                <span className={styles.meta}>{entry.type}</span>
                                {active && loading && <Spinner size="sm" label="Loading" />}
                            </button>
                        </li>
                    );
                })}
                {!results.length && <li className={styles.meta}>No headphones match “{query}”.</li>}
            </ul>
        </div>
    );
}
