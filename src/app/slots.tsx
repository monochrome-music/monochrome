import { AnimatePresence, m } from 'motion/react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLayout } from './layoutStore';
import { useSlotHost, type SlotName } from './slotHosts';
import styles from './slots.module.css';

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

const PANEL_VARIANTS = {
    hidden: { opacity: 0 },
    shown: { opacity: 1, transition: { duration: 0.15, ease: 'easeOut' } },
    exit: (closing: boolean) =>
        closing
            ? { opacity: 0, transition: { delay: 0.25, duration: 0.15 } }
            : { opacity: 0, transition: { duration: 0 } },
} as const;

export function SidePanelSlot({ view, children }: { view: string; children: ReactNode }) {
    const current = useLayout((state) => state.sidePanel);
    const closing = current === null;
    return (
        <Slot name="panel">
            <AnimatePresence custom={closing}>
                {current === view && (
                    <m.div
                        key={view}
                        className={styles.panelView}
                        variants={PANEL_VARIANTS}
                        initial="hidden"
                        animate="shown"
                        exit="exit"
                    >
                        {children}
                    </m.div>
                )}
            </AnimatePresence>
        </Slot>
    );
}
