import clsx from 'clsx';
import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation } from 'wouter';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { useSetting } from '@/stores/settings';
import { useLayer } from '@/ui/overlay/useLayer';
import { useLayout } from '../layoutStore';
import { registerHost } from '../slotHosts';
import { Header } from './Header';
import { MobileNav } from './MobileNav';
import styles from './Shell.module.css';
import { Sidebar } from './Sidebar';

const playerHostRef = registerHost('player');
const panelHostRef = registerHost('panel');

export function Shell({ children }: { children: ReactNode }) {
    const collapsed = useSetting('sidebarCollapsed');
    const panelOpen = useLayout((state) => state.sidePanel !== null);
    const closeSidePanel = useLayout((state) => state.closeSidePanel);
    const mainRef = useRef<HTMLElement>(null);
    const [location] = useLocation();
    const mobile = useMediaQuery('(max-width: 768px)');

    useEffect(() => {
        mainRef.current?.scrollTo({ top: 0 });
    }, [location]);

    useLayer(panelOpen, closeSidePanel);

    return (
        <div className={clsx(styles.shell, collapsed && styles.collapsed, mobile && styles.mobile)}>
            {!mobile && <Sidebar />}
            <main ref={mainRef} className={styles.main}>
                <Header />
                <div className={styles.page}>{children}</div>
            </main>
            <div ref={playerHostRef} className={styles.player} />
            <aside
                ref={panelHostRef}
                className={clsx(styles.panel, panelOpen && styles.panelOpen)}
                aria-hidden={!panelOpen}
                inert={!panelOpen}
            />
            {mobile && <MobileNav />}
        </div>
    );
}
