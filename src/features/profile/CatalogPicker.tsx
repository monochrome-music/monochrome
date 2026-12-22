import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { search } from '@/engine/api/search';
import type { Album, Track } from '@/engine/types';
import { useQuery } from '@/features/shared';
import { Cover, SearchInput, Spinner } from '@/ui';
import styles from './EditProfile.module.css';
import { useDebounced } from './useDebounced';
import { useCovers } from '@/stores/customCovers';

interface CatalogPickerProps {
    includeTracks: boolean;
    placeholder: string;
    onPick: (item: Track | Album) => void;
    disabled?: boolean;
}

function PickerResult({ item, onPick }: { item: Track | Album; onPick: (item: Track | Album) => void }) {
    const covers = useCovers();
    const { t } = useTranslation();
    return (
        <button
            type="button"
            role="option"
            aria-selected={false}
            className={styles.result}
            onClick={() => onPick(item)}
        >
            <Cover src={item.kind === 'track' ? covers.track(item, 160) : covers.album(item, 160)} size="xs" />
            <span className={styles.resultText}>
                <span className={styles.resultTitle}>{item.title}</span>
                <span className={styles.resultSub}>
                    {t('account.profile.pickerSubtitle', {
                        type: item.kind === 'track' ? t('account.profile.song') : t('common.nouns.album'),
                        artist: item.artist.name,
                    })}
                </span>
            </span>
        </button>
    );
}

interface PickerResultsProps {
    items: (Track | Album)[];
    loading: boolean;
    onPick: (item: Track | Album) => void;
}

function PickerResults({ items, loading, onPick }: PickerResultsProps) {
    const { t } = useTranslation();
    if (loading && !items.length)
        return (
            <div className={styles.resultsNote}>
                <Spinner size="sm" />
            </div>
        );
    if (!items.length) return <div className={styles.resultsNote}>{t('account.profile.noResults')}</div>;
    return items.map((item) => <PickerResult key={`${item.kind}:${item.id}`} item={item} onPick={onPick} />);
}

export function CatalogPicker({ includeTracks, placeholder, onPick, disabled = false }: CatalogPickerProps) {
    const { t } = useTranslation();
    const [query, setQuery] = useState('');
    const term = useDebounced(query.trim(), 350);
    const results = useQuery(term ? `profile-picker:${term}` : null, (signal) => search(term, { signal }));
    const items: (Track | Album)[] = results.data
        ? [
              ...(includeTracks ? results.data.tracks.slice(0, 3) : []),
              ...results.data.albums.slice(0, includeTracks ? 3 : 6),
          ]
        : [];

    const pick = (item: Track | Album) => {
        onPick(item);
        setQuery('');
    };

    return (
        <div className={styles.picker}>
            <SearchInput
                value={query}
                onValueChange={setQuery}
                placeholder={placeholder}
                aria-label={placeholder}
                disabled={disabled}
            />
            {term && (
                <div className={styles.results} role="listbox" aria-label={t('account.profile.searchResults')}>
                    <PickerResults items={items} loading={results.loading} onPick={pick} />
                </div>
            )}
        </div>
    );
}
