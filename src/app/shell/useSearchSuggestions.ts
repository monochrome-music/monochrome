import { useEffect, useState } from 'react';
import { search } from '@/engine/api/search';
import { filterTracks } from '@/engine/storage/content-blocking';
import type { Track } from '@/engine/types';
import { isAbortError } from '@/lib/async';

const DELAY_MS = 200;
const LIMIT = 8;

export function useSearchSuggestions(query: string): readonly Track[] | null {
    const [result, setResult] = useState<{ query: string; tracks: readonly Track[] }>({ query: '', tracks: [] });

    useEffect(() => {
        if (query.length < 2) return;
        const controller = new AbortController();
        const timer = window.setTimeout(() => {
            search(query, { hint: true, signal: controller.signal })
                .then((found) => setResult({ query, tracks: filterTracks([...found.tracks]).slice(0, LIMIT) }))
                .catch((error: unknown) => {
                    if (!isAbortError(error)) setResult({ query, tracks: [] });
                });
        }, DELAY_MS);
        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [query]);

    return result.query === query ? result.tracks : null;
}
