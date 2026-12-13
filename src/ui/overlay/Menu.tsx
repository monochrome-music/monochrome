import { Menu as BaseMenu } from '@base-ui/react/menu';
import type { HTMLProps } from '@base-ui/react/types';
import { useState, type ReactElement, type ReactNode } from 'react';
import { MenuSurface } from './MenuSurface';
import type { Placement } from './useAnchoredPosition';
import { useLayer } from './useLayer';

interface MenuProps {
    trigger: (props: HTMLProps) => ReactElement;
    children: ReactNode;
    placement?: Placement;
    label?: string;
    className?: string;
}

export function Menu({ trigger, children, placement = 'bottom-start', label, className }: MenuProps) {
    const [open, setOpen] = useState(false);
    useLayer(open, () => setOpen(false));

    return (
        <BaseMenu.Root open={open} onOpenChange={setOpen} modal={false}>
            <BaseMenu.Trigger render={(props) => trigger(props)} />
            <MenuSurface placement={placement} label={label} className={className}>
                {children}
            </MenuSurface>
        </BaseMenu.Root>
    );
}
