import { useLayoutEffect } from 'react';

export interface Point {
    x: number;
    y: number;
}

export type Anchor = HTMLElement | Point | null;
export type Placement = 'bottom-start' | 'bottom-end' | 'bottom' | 'top-start' | 'top-end' | 'top';

const MARGIN = 8;

function anchorRect(anchor: HTMLElement | Point) {
    if (anchor instanceof HTMLElement) return anchor.getBoundingClientRect();
    return new DOMRect(anchor.x, anchor.y, 0, 0);
}

function place(floating: HTMLElement, anchor: HTMLElement | Point, placement: Placement, gap: number) {
    const rect = anchorRect(anchor);
    const width = floating.offsetWidth;
    const height = floating.offsetHeight;
    const [side, align = 'center'] = placement.split('-');
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const below = rect.bottom + gap;
    const above = rect.top - gap - height;
    let top = side === 'top' ? above : below;
    if (side === 'top' && top < MARGIN && below + height <= vh - MARGIN) top = below;
    if (side === 'bottom' && top + height > vh - MARGIN && above >= MARGIN) top = above;

    let left = rect.left + rect.width / 2 - width / 2;
    if (align === 'start') left = rect.left;
    if (align === 'end') left = rect.right - width;

    left = Math.min(Math.max(MARGIN, left), vw - width - MARGIN);
    top = Math.min(Math.max(MARGIN, top), vh - height - MARGIN);

    floating.style.setProperty('--x', `${Math.round(left)}px`);
    floating.style.setProperty('--y', `${Math.round(top)}px`);
    floating.style.setProperty('--max-h', `${vh - MARGIN * 2}px`);
    floating.dataset.positioned = 'true';
}

export function useAnchoredPosition(
    floating: HTMLElement | null,
    anchor: Anchor,
    placement: Placement = 'bottom-start',
    gap = 6
) {
    const anchorX = anchor && !(anchor instanceof HTMLElement) ? anchor.x : null;
    const anchorY = anchor && !(anchor instanceof HTMLElement) ? anchor.y : null;
    const anchorElement = anchor instanceof HTMLElement ? anchor : null;

    useLayoutEffect(() => {
        const target = anchorElement ?? (anchorX !== null && anchorY !== null ? { x: anchorX, y: anchorY } : null);
        if (!floating || !target) return;

        const update = () => place(floating, target, placement, gap);
        update();
        const observer = new ResizeObserver(update);
        observer.observe(floating);
        window.addEventListener('resize', update);
        window.addEventListener('scroll', update, true);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', update);
            window.removeEventListener('scroll', update, true);
        };
    }, [floating, anchorElement, anchorX, anchorY, placement, gap]);
}
