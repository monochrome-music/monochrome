import type { Track } from '@/engine/types';

export type SearchOption =
    { kind: 'history'; query: string } | { kind: 'term'; query: string } | { kind: 'track'; track: Track };

export const optionId = (listId: string, index: number): string => `${listId}-${index}`;

export const searchOptions = (
    query: string,
    history: readonly string[],
    tracks: readonly Track[] | null
): SearchOption[] => {
    if (!query) return history.map((entry) => ({ kind: 'history', query: entry }));
    if (!tracks || query.length < 2) return [];
    return [{ kind: 'term', query }, ...tracks.map((track) => ({ kind: 'track' as const, track }))];
};

export const stepIndex = (index: number, step: 1 | -1, length: number): number => {
    if (index < 0) return step > 0 ? 0 : length - 1;
    return (index + step + length) % length;
};
