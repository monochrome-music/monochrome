import { describe, expect, it } from 'vitest';
import { moveItem, nudgeTarget, occurrenceKeys } from './sortOrder';

describe('sort order helpers', () => {
    it('moves an item down and up', () => {
        expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
        expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
    });

    it('leaves the source untouched', () => {
        const items = ['a', 'b'];
        moveItem(items, 0, 1);
        expect(items).toEqual(['a', 'b']);
    });

    it('nudges within bounds only', () => {
        expect(nudgeTarget(0, -1, 3)).toBeNull();
        expect(nudgeTarget(2, 1, 3)).toBeNull();
        expect(nudgeTarget(1, 1, 3)).toBe(2);
        expect(nudgeTarget(-1, 1, 3)).toBeNull();
    });

    it('keys repeated items by occurrence', () => {
        expect(occurrenceKeys([1, 2, 1, 1], (item) => item)).toEqual(['1:0', '2:0', '1:1', '1:2']);
    });

    it('keeps a moved unique item key stable', () => {
        const before = occurrenceKeys(['a', 'b', 'c'], (item) => item);
        const after = occurrenceKeys(moveItem(['a', 'b', 'c'], 0, 2), (item) => item);
        expect(after).toEqual([before[1], before[2], before[0]]);
    });
});
