import { Menu as BaseMenu } from '@base-ui/react/menu';
import { useMemo, useState, type ReactNode } from 'react';
import { MenuSurface } from './MenuSurface';
import type { Anchor, Placement } from './useAnchoredPosition';
import { useLayer } from './useLayer';

interface MenuPopoverProps {
    open: boolean;
    onClose: () => void;
    anchor: Anchor;
    placement?: Placement;
    label?: string;
    id?: string;
    className?: string;
    children: ReactNode;
}

const pointAnchor = (x: number, y: number) => ({ getBoundingClientRect: () => new DOMRect(x, y, 0, 0) });

export function MenuPopover({ open, onClose, anchor, placement = 'bottom-start', ...surface }: MenuPopoverProps) {
    const [shown, setShown] = useState<Anchor>(anchor);
    if (anchor && anchor !== shown) setShown(anchor);
    useLayer(open, onClose);

    const element = shown instanceof HTMLElement ? shown : null;
    const x = shown instanceof HTMLElement ? null : (shown?.x ?? null);
    const y = shown instanceof HTMLElement ? null : (shown?.y ?? null);
    const point = useMemo(() => (x === null || y === null ? null : pointAnchor(x, y)), [x, y]);

    return (
        <BaseMenu.Root
            open={open}
            modal={false}
            onOpenChange={(next, details) => {
                if (next) return;
                const target = details.event.target;
                if (details.reason === 'outside-press' && target instanceof Node && element?.contains(target)) return;
                onClose();
            }}
        >
            <MenuSurface placement={placement} anchor={element ?? point} {...surface} />
        </BaseMenu.Root>
    );
}
