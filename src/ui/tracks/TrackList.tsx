import { useVirtualizer } from '@tanstack/react-virtual';
import clsx from 'clsx';
import {
    Fragment,
    useEffect,
    useEffectEvent,
    useLayoutEffect,
    useRef,
    useState,
    type FocusEvent,
    type ReactNode,
} from 'react';
import { rowParts, scrollParent, withPinned } from '../layout/virtualRange';
import styles from './Track.module.css';

const VIRTUALIZE_ABOVE = 100;
const ESTIMATE = 62;
const OVERSCAN = 10;
const SAMPLE_LIMIT = 64;

export interface TrackListRows {
    count: number;
    render: (index: number) => ReactNode;
    rowKey: (index: number) => string | number;
    pinned?: readonly (number | null)[];
    reveal?: number | null;
    virtualizeAbove?: number;
    estimate?: number;
}

interface TrackListProps {
    children?: ReactNode;
    rows?: TrackListRows;
    showAlbum?: boolean;
    label?: string;
    className?: string;
}

interface RowsProps {
    rows: TrackListRows;
    label?: string;
    className: string;
}

const rowIndexOf = (event: FocusEvent) => {
    const holder = event.target instanceof Element ? event.target.closest('[data-index]') : null;
    const index = Number(holder?.getAttribute('data-index') ?? Number.NaN);
    return Number.isInteger(index) ? index : null;
};

const indexOfKey = (rows: TrackListRows, key: string | number) => {
    for (let index = 0; index < rows.count; index++) if (rows.rowKey(index) === key) return index;
    return null;
};

function PlainRows({ rows, label, className }: RowsProps) {
    const list = useRef<HTMLDivElement>(null);
    const { reveal } = rows;

    useEffect(() => {
        if (reveal === null || reveal === undefined) return;
        list.current?.children[reveal]?.scrollIntoView({ block: 'nearest' });
    }, [reveal]);

    return (
        <div ref={list} role="list" aria-label={label} className={className}>
            {Array.from({ length: rows.count }, (_, index) => (
                <Fragment key={rows.rowKey(index)}>{rows.render(index)}</Fragment>
            ))}
        </div>
    );
}

function VirtualRows({ rows, label, className }: RowsProps) {
    const list = useRef<HTMLDivElement>(null);
    const [scroller, setScroller] = useState<HTMLElement | null>(null);
    const [margin, setMargin] = useState(0);
    const [gap, setGap] = useState(0);
    const [focused, setFocused] = useState<string | number | null>(null);
    const [typical, setTypical] = useState<number | null>(null);
    const sampled = useRef(0);

    useLayoutEffect(() => {
        const node = list.current;
        const parent = node && scrollParent(node);
        if (!node || !parent) return;
        setScroller(parent);
        const measure = () => {
            const top = node.getBoundingClientRect().top - parent.getBoundingClientRect().top;
            setMargin(Math.round(top + parent.scrollTop - parent.clientTop));
            setGap(Number.parseFloat(getComputedStyle(node).rowGap) || 0);
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(parent);
        for (const child of parent.children) observer.observe(child);
        return () => observer.disconnect();
    }, []);

    const focusedIndex = focused === null ? null : indexOfKey(rows, focused);

    const virtualizer = useVirtualizer({
        count: rows.count,
        getScrollElement: () => scroller,
        estimateSize: () => typical ?? rows.estimate ?? ESTIMATE,
        overscan: OVERSCAN,
        scrollMargin: margin,
        gap,
        getItemKey: rows.rowKey,
        rangeExtractor: (range) => withPinned(range, [...(rows.pinned ?? []), focusedIndex]),
        enabled: scroller !== null,
        onChange: (instance) => {
            const sizes = instance.itemSizeCache;
            if (sizes.size === sampled.current || sizes.size > SAMPLE_LIMIT) return;
            sampled.current = sizes.size;
            const sorted = [...sizes.values()].sort((a, b) => a - b);
            const median = sorted[sorted.length >> 1];
            if (median && Math.abs(median - (typical ?? 0)) >= 1) setTypical(median);
        },
    });

    const reveal = useEffectEvent((index: number) => virtualizer.scrollToIndex(index, { align: 'auto' }));
    useEffect(() => {
        if (scroller && rows.reveal !== null && rows.reveal !== undefined) reveal(rows.reveal);
    }, [scroller, rows.reveal]);

    const items = virtualizer.getVirtualItems();
    const first = items[0];
    const last = items.at(-1);
    const before = first ? first.start - margin : 0;
    const after = last ? Math.max(0, virtualizer.getTotalSize() - (last.end - margin)) : 0;

    return (
        <div
            ref={list}
            role="list"
            aria-label={label}
            className={clsx(className, styles.virtualList)}
            style={{ paddingTop: before, paddingBottom: after }}
            onFocus={(event) => {
                const index = rowIndexOf(event);
                if (index !== null) setFocused(rows.rowKey(index));
            }}
        >
            {rowParts(items, gap).map((part) =>
                part.kind === 'gap' ? (
                    <div key={part.key} role="none" aria-hidden style={{ height: part.size }} />
                ) : (
                    <div
                        key={part.row.key}
                        role="none"
                        data-index={part.row.index}
                        ref={virtualizer.measureElement}
                        className={styles.virtualRow}
                    >
                        {rows.render(part.row.index)}
                    </div>
                )
            )}
        </div>
    );
}

export function TrackList({ children, rows, showAlbum = false, label, className }: TrackListProps) {
    const classes = clsx(styles.list, showAlbum && styles.withAlbum, className);
    if (rows) {
        const Rows = rows.count > (rows.virtualizeAbove ?? VIRTUALIZE_ABOVE) ? VirtualRows : PlainRows;
        return <Rows rows={rows} label={label} className={classes} />;
    }
    return (
        <div role="list" aria-label={label} className={classes}>
            {children}
        </div>
    );
}
