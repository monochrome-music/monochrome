import { beforeEach, describe, expect, it } from 'vitest';
import type { Track } from '@/engine/types';
import {
    addRange,
    allSelected,
    clearSelection,
    releaseSelection,
    selectAll,
    selectedTracksOf,
    toggleIndex,
    useSelection,
} from './selection';

const tracks = ['a', 'b', 'c', 'd'].map((id) => ({ id }) as Track);

describe('selection helpers', () => {
    beforeEach(clearSelection);

    it('toggles an index in and out', () => {
        const once = toggleIndex(new Set(), 2);
        expect([...once]).toEqual([2]);
        expect([...toggleIndex(once, 2)]).toEqual([]);
    });

    it('adds an inclusive range in either direction', () => {
        expect([...addRange(new Set([0]), 3, 1)].sort()).toEqual([0, 1, 2, 3]);
    });

    it('maps selected indexes to tracks in list order', () => {
        expect(selectedTracksOf(tracks, new Set([3, 1])).map((track) => track.id)).toEqual(['b', 'd']);
    });

    it('selects every track in the list', () => {
        useSelection.setState({ owner: 'x', tracks, selected: new Set([1]), anchor: 1 });
        expect(allSelected(useSelection.getState())).toBe(false);
        selectAll();
        const state = useSelection.getState();
        expect(allSelected(state)).toBe(true);
        expect(selectedTracksOf(state.tracks, state.selected)).toEqual(tracks);
    });

    it('only releases the selection held by the same owner', () => {
        useSelection.setState({ owner: 'x', tracks, selected: new Set([0]), anchor: 0 });
        releaseSelection('y');
        expect(useSelection.getState().owner).toBe('x');
        releaseSelection('x');
        expect(useSelection.getState().selected.size).toBe(0);
    });
});
