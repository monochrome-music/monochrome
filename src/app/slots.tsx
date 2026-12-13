import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLayout } from './layoutStore';
import { useSlotHost, type SlotName } from './slotHosts';

function Slot({ name, children }: { name: SlotName; children: ReactNode }) {
    const host = useSlotHost(name);
    return host ? createPortal(children, host) : null;
}

export function PlayerBarSlot({ children }: { children: ReactNode }) {
    return <Slot name="player">{children}</Slot>;
}

export function HeaderAccountSlot({ children }: { children: ReactNode }) {
    return <Slot name="account">{children}</Slot>;
}

export function SidePanelSlot({ view, children }: { view: string; children: ReactNode }) {
    const active = useLayout((state) => state.sidePanel === view);
    return active ? <Slot name="panel">{children}</Slot> : null;
}
