import clsx from 'clsx';
import { Clock, Search, X } from 'lucide-react';
import type { MouseEvent } from 'react';
import { coverSrc, trackArtists } from '@/features/shared/paths';
import styles from './SearchDropdown.module.css';
import { optionId, type SearchOption } from './searchOptions';

interface SearchDropdownProps {
    id: string;
    options: readonly SearchOption[];
    activeIndex: number;
    onSelect: (option: SearchOption) => void;
    onRemove: (query: string) => void;
    onClear: () => void;
}

const keepFocus = (event: MouseEvent) => event.preventDefault();

function OptionBody({ option }: { option: SearchOption }) {
    if (option.kind !== 'track') {
        return (
            <>
                {option.kind === 'history' ? <Clock className={styles.icon} /> : <Search className={styles.icon} />}
                <span className={styles.text}>{option.query}</span>
            </>
        );
    }
    const { track } = option;
    const cover = coverSrc(track.album?.cover, 80);
    return (
        <>
            {cover ? <img src={cover} alt="" className={styles.cover} /> : <span className={styles.cover} />}
            <span className={styles.text}>
                <span className={styles.title}>{track.title}</span>
                <span className={styles.subtitle}>
                    {trackArtists(track)
                        .map((artist) => artist.name)
                        .join(', ')}
                </span>
            </span>
        </>
    );
}

export function SearchDropdown({ id, options, activeIndex, onSelect, onRemove, onClear }: SearchDropdownProps) {
    const history = options[0]?.kind === 'history';
    return (
        <div className={styles.dropdown} onMouseDown={keepFocus}>
            <div id={id} role="listbox" aria-label={history ? 'Recent searches' : 'Suggestions'}>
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
                                aria-label={`Remove ${option.query} from history`}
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
                    Clear all history
                </button>
            )}
        </div>
    );
}
