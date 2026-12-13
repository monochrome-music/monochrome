import type { ReactNode } from 'react';
import { MenuPopover } from './MenuPopover';
import type { ContextMenuState } from './useContextMenu';

interface ContextMenuProps {
    state: ContextMenuState;
    label?: string;
    children: ReactNode;
}

export function ContextMenu({ state, label, children }: ContextMenuProps) {
    return (
        <MenuPopover
            open={state.open}
            anchor={state.point}
            onClose={state.close}
            label={label}
            placement="bottom-start"
        >
            {children}
        </MenuPopover>
    );
}
