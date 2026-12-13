import { describe, expect, it } from 'vitest';
import { rowParts, withPinned } from './virtualRange';

const range = { startIndex: 10, endIndex: 12, overscan: 1, count: 100 };

describe('virtual range helpers', () => {
    it('returns the overscanned range when nothing is pinned', () => {
        expect(withPinned(range, [])).toEqual([9, 10, 11, 12, 13]);
    });

    it('adds pinned rows in order and ignores invalid ones', () => {
        expect(withPinned(range, [2, null, 50, 11, 400, -1])).toEqual([2, 9, 10, 11, 12, 13, 50]);
    });

    it('inserts spacers between non-adjacent rows', () => {
        const rows = [
            { index: 2, start: 100, end: 150 },
            { index: 9, start: 450, end: 500 },
            { index: 10, start: 504, end: 554 },
        ];
        const parts = rowParts(rows, 4);
        expect(parts.map((part) => part.kind)).toEqual(['row', 'gap', 'row', 'row']);
        expect(parts[1]).toEqual({ kind: 'gap', key: 'gap-9', size: 292 });
    });
});
