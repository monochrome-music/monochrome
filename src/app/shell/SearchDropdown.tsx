import clsx from 'clsx';
import { Clock, Search, X } from 'lucide-react';
import type { MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { trackArtists } from '@/features/shared/paths';
import { formatList } from '@/i18n/format';
import styles from './SearchDropdown.module.css';
import { optionId, type SearchOption } from './searchOptions';
import { useCovers } from '@/stores/customCovers';

interface SearchDropdownProps {
    id: string;
    options: readonly SearchOption[];
    activeIndex: number;
    onSelect: (option: SearchOption) => void;
    onRemove: (query: string) => void;
    onClear: () => void;
}

const ARTIST_LIST: Intl.ListFormatOptions = { style: 'short', type: 'unit' };

const keepFocus = (event: MouseEvent) => event.preventDefault();

function OptionBody({ option }: { option: SearchOption }) {
    const covers = useCovers();
    if (option.kind !== 'track') {
        return (
            <>
                {option.kind === 'history' ? <Clock className={styles.icon} /> : <Search className={styles.icon} />}
                <span className={styles.text}>{option.query}</span>
            </>
        );
    }
    const { track } = option;
    const cover = covers.track(track, 80);
    return (
        <>
            {cover ? <img src={cover} alt="" className={styles.cover} /> : <span className={styles.cover} />}
            <span className={styles.text}>
                <span className={styles.title}>{track.title}</span>
                <span className={styles.subtitle}>
                    {formatList(
                        trackArtists(track).map((artist) => artist.name),
                        ARTIST_LIST
                    )}
                </span>
            </span>
        </>
    );
}

export function SearchDropdown({ id, options, activeIndex, onSelect, onRemove, onClear }: SearchDropdownProps) {
    const { t } = useTranslation();
    const history = options[0]?.kind === 'history';
    return (
        <div className={styles.dropdown} onMouseDown={keepFocus}>
            <div id={id} role="listbox" aria-label={history ? t('shell.search.recent') : t('shell.search.suggestions')}>
                {options.map((option, index) => (
                    <div
                        key={option.kind === 'track' ? `t${option.track.id}` : `${option.kind}${option.query}`}
                        id={optionId(id, index)}
                        role="option"
                        aria-selected={index === activeIndex}
                        className={clsx(styles.item, index === activeIndex && styles.active)}
                        onClick={() => onSelect(option)}
                    >
                        <OptionBody option={option} />
                        {option.kind === 'history' && (
                            <button
                                type="button"
                                className={styles.remove}
                                aria-label={t('shell.search.removeHistory', { query: option.query })}
                                onClick={(event) => {
                                    event.stopPropagation();
                                    onRemove(option.query);
                                }}
                            >
                                <X />
                            </button>
                        )}
                    </div>
                ))}
            </div>
            {history && (
                <button type="button" className={styles.clear} onClick={onClear}>
                    {t('shell.search.clearHistory')}
                </button>
            )}
        </div>
    );
}
