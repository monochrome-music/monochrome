import { defaultRangeExtractor, type Range } from '@tanstack/react-virtual';

export interface RowSlice {
    index: number;
    start: number;
    end: number;
}

export type RowPart<T extends RowSlice> = { kind: 'row'; row: T } | { kind: 'gap'; key: string; size: number };

export const withPinned = (range: Range, pinned: readonly (number | null | undefined)[]): number[] => {
    const indexes = defaultRangeExtractor(range);
    const extra = pinned.filter(
        (index): index is number =>
            typeof index === 'number' && index >= 0 && index < range.count && !indexes.includes(index)
    );
    if (!extra.length) return indexes;
    return [...new Set([...indexes, ...extra])].sort((a, b) => a - b);
};

export const rowParts = <T extends RowSlice>(rows: readonly T[], gap: number): RowPart<T>[] => {
    const parts: RowPart<T>[] = [];
    rows.forEach((row, position) => {
        const previous = rows[position - 1];
        if (previous && row.index > previous.index + 1) {
            parts.push({ kind: 'gap', key: `gap-${row.index}`, size: Math.max(0, row.start - previous.end - gap * 2) });
        }
        parts.push({ kind: 'row', row });
    });
    return parts;
};

export const scrollParent = (element: HTMLElement): HTMLElement | null => {
    for (let node = element.parentElement; node; node = node.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(node).overflowY)) return node;
    }
    return null;
};
