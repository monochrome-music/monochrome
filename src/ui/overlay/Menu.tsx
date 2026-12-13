import { useId, useState, type ReactNode } from 'react';
import { MenuPopover } from './MenuPopover';
import type { Placement } from './useAnchoredPosition';

interface MenuTriggerProps {
    ref: (element: HTMLElement | null) => void;
    onClick: () => void;
    'aria-haspopup': 'menu';
    'aria-expanded': boolean;
    'aria-controls': string | undefined;
}

interface MenuProps {
    trigger: (props: MenuTriggerProps) => ReactNode;
    children: ReactNode;
    placement?: Placement;
    label?: string;
    className?: string;
}

export function Menu({ trigger, children, placement = 'bottom-start', label, className }: MenuProps) {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const [open, setOpen] = useState(false);
    const id = useId();

    return (
        <>
            {trigger({
                ref: setAnchor,
                onClick: () => setOpen((value) => !value),
                'aria-haspopup': 'menu',
                'aria-expanded': open,
                'aria-controls': open ? id : undefined,
            })}
            <MenuPopover
                id={id}
                open={open}
                anchor={anchor}
                placement={placement}
                label={label}
                className={className}
                onClose={() => setOpen(false)}
            >
                {children}
            </MenuPopover>
        </>
    );
}
