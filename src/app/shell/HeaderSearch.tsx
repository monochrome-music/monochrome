import { type KeyboardEvent, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useRoute } from 'wouter';
import {
    addToSearchHistory,
    clearSearchHistory,
    getSearchHistory,
    removeFromSearchHistory,
    subscribeSearchHistory,
} from '@/engine/storage/search-history';
import type { Track } from '@/engine/types';
import { trackPath } from '@/features/shared/paths';
import { SearchInput } from '@/ui/controls/SearchInput';
import styles from './Header.module.css';
import { SearchDropdown } from './SearchDropdown';
import { optionId, searchOptions, stepIndex, type SearchOption } from './searchOptions';
import { useSearchSuggestions } from './useSearchSuggestions';

const SEARCH_DELAY_MS = 3000;
const SHARE_LINK = /monochrome\.(?:st|tf)\/|monochrome\.samidy\.com\//;

const sharedPath = (query: string): string | null => {
    if (!SHARE_LINK.test(query)) return null;
    try {
        const segments = new URL(query.startsWith('http') ? query : `https://${query}`).pathname
            .split('/')
            .filter(Boolean);
        return segments.length ? `/${segments.slice(0, 2).join('/')}` : null;
    } catch {
        return null;
    }
};

const useSearchNavigation = (routeQuery: string) => {
    const [, navigate] = useLocation();
    const timer = useRef<number | undefined>(undefined);

    useEffect(() => () => window.clearTimeout(timer.current), []);

    const go = (query: string, replace: boolean) => {
        window.clearTimeout(timer.current);
        const next = query.trim();
        if (!next) return;
        const path = sharedPath(next);
        if (path) return navigate(path);
        addToSearchHistory(next);
        if (next !== routeQuery) navigate(`/search/${encodeURIComponent(next)}`, { replace });
    };

    const schedule = (query: string, replace: boolean) => {
        window.clearTimeout(timer.current);
        const path = sharedPath(query.trim());
        if (path) return navigate(path);
        timer.current = window.setTimeout(() => go(query, replace), SEARCH_DELAY_MS);
    };

    const openTrack = (track: Track) => {
        window.clearTimeout(timer.current);
        addToSearchHistory(track.title);
        navigate(trackPath(track.id));
    };

    return { go, schedule, openTrack };
};

export function HeaderSearch() {
    const { t } = useTranslation();
    const [onSearch, params] = useRoute<{ query: string }>('/search/:query');
    const routeQuery = onSearch ? decodeURIComponent(params.query) : '';
    const [value, setValue] = useState(routeQuery);
    const [syncedQuery, setSyncedQuery] = useState(routeQuery);
    const [focused, setFocused] = useState(false);
    const [dismissed, setDismissed] = useState(false);
    const [active, setActive] = useState(-1);
    const input = useRef<HTMLInputElement>(null);
    const listId = useId();
    const history = useSyncExternalStore(subscribeSearchHistory, getSearchHistory);
    const { go, schedule, openTrack } = useSearchNavigation(routeQuery);

    if (routeQuery !== syncedQuery) {
        setSyncedQuery(routeQuery);
        if (routeQuery) setValue(routeQuery);
    }

    const trimmed = value.trim();
    const tracks = useSearchSuggestions(focused ? trimmed : '');
    const options = searchOptions(trimmed, history, tracks);
    const open = focused && !dismissed && options.length > 0;

    useEffect(() => {
        if (active >= 0) document.getElementById(optionId(listId, active))?.scrollIntoView({ block: 'nearest' });
    }, [active, listId]);

    const close = () => {
        setDismissed(true);
        setActive(-1);
        input.current?.blur();
    };

    const select = (option: SearchOption) => {
        close();
        if (option.kind !== 'track') {
            setValue(option.query);
            go(option.query, false);
            return;
        }
        openTrack(option.track);
    };

    const onValueChange = (next: string) => {
        setValue(next);
        setActive(-1);
        setDismissed(false);
        schedule(next, onSearch);
    };

    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Escape') return setDismissed(true);
        if (!open) return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const step = event.key === 'ArrowDown' ? 1 : -1;
            setActive((index) => stepIndex(index, step, options.length));
            return;
        }
        const option = options[active];
        if (event.key === 'Enter' && option) {
            event.preventDefault();
            select(option);
        }
    };

    return (
        <div className={styles.search}>
            <SearchInput
                ref={input}
                value={value}
                onValueChange={onValueChange}
                onSubmit={(query) => {
                    close();
                    go(query, false);
                }}
                onFocus={() => {
                    setFocused(true);
                    setDismissed(false);
                }}
                onBlur={() => {
                    setFocused(false);
                    setActive(-1);
                }}
                onClick={() => setDismissed(false)}
                onKeyDown={onKeyDown}
                placeholder={t('shell.search.placeholder')}
                aria-label={t('common.actions.search')}
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={open}
                aria-controls={open ? listId : undefined}
                aria-activedescendant={open && active >= 0 ? optionId(listId, active) : undefined}
                name="q"
                size="lg"
                className={open ? styles.searchOpen : undefined}
            />
            {open && (
                <SearchDropdown
                    id={listId}
                    options={options}
                    activeIndex={active}
                    onSelect={select}
                    onRemove={removeFromSearchHistory}
                    onClear={clearSearchHistory}
                />
            )}
        </div>
    );
}
