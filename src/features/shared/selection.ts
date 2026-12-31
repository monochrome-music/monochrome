import { create } from 'zustand';
import type { Track } from '@/engine/types';

interface SelectionState {
    owner: string | null;
    tracks: readonly Track[];
    selected: ReadonlySet<number>;
    anchor: number | null;
    copied: readonly Track[];
}

export const EMPTY_SELECTION: ReadonlySet<number> = new Set();

export const useSelection = create<SelectionState>()(() => ({
    owner: null,
    tracks: [],
    selected: EMPTY_SELECTION,
    anchor: null,
    copied: [],
}));

export const selectedTracksOf = (tracks: readonly Track[], selected: ReadonlySet<number>): Track[] =>
    tracks.filter((_, index) => selected.has(index));

export const clearSelection = (): void =>
    useSelection.setState({ owner: null, tracks: [], selected: EMPTY_SELECTION, anchor: null });

export const allSelected = (state: Pick<SelectionState, 'tracks' | 'selected'>): boolean =>
    state.selected.size >= state.tracks.length;

export const selectAll = (): void =>
    useSelection.setState((state) => ({ selected: new Set(state.tracks.keys()), anchor: null }));

export const releaseSelection = (owner: string): void => {
    if (useSelection.getState().owner === owner) clearSelection();
};

export const toggleIndex = (selected: ReadonlySet<number>, index: number): ReadonlySet<number> => {
    const next = new Set(selected);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    return next;
};

export const addRange = (selected: ReadonlySet<number>, from: number, to: number): ReadonlySet<number> => {
    const next = new Set(selected);
    for (let i = Math.min(from, to); i <= Math.max(from, to); i++) next.add(i);
    return next;
};
