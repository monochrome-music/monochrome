import clsx from 'clsx';
import { ChevronLeft, X } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useLocation } from 'wouter';
import { useSettingState } from '@/stores/settings';
import { IconButton } from '@/ui/controls/IconButton';
import { useLayer } from '@/ui/overlay/useLayer';
import { useLayout } from '../layoutStore';
import { PRIMARY_NAV, SECONDARY_NAV } from './navItems';
import { PinnedNav } from './PinnedNav';
import styles from './Sidebar.module.css';
import { SidebarNavList } from './SidebarNavList';

export function Sidebar() {
    const [collapsed, setCollapsed] = useSettingState('sidebarCollapsed');
    const mobileOpen = useLayout((state) => state.mobileNavOpen);
    const setMobileNavOpen = useLayout((state) => state.setMobileNavOpen);
    const [location] = useLocation();

    useEffect(() => setMobileNavOpen(false), [location, setMobileNavOpen]);
    useLayer(mobileOpen, () => setMobileNavOpen(false));

    return (
        <>
            <aside
                className={clsx(styles.sidebar, collapsed && styles.collapsed, mobileOpen && styles.open)}
                aria-label="Main"
            >
                <div className={styles.top}>
                    <Link href="/" className={styles.brand} aria-label="Monochrome home">
                        <img src="/images/monochrome_logo.svg" alt="" className={styles.logo} />
                        <span className={styles.brandName}>Monochrome</span>
                    </Link>
                    <IconButton
                        label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                        icon={<ChevronLeft />}
                        size="xs"
                        className={styles.collapse}
                        aria-expanded={!collapsed}
                        onClick={() => setCollapsed(!collapsed)}
                    />
                    <IconButton
                        label="Close menu"
                        icon={<X />}
                        size="sm"
                        className={styles.close}
                        onClick={() => setMobileNavOpen(false)}
                    />
                </div>
                <nav className={styles.nav}>
                    <SidebarNavList items={PRIMARY_NAV} collapsed={collapsed} />
                </nav>
                <PinnedNav collapsed={collapsed} />
                <nav className={styles.secondary} aria-label="More">
                    <SidebarNavList items={SECONDARY_NAV} collapsed={collapsed} />
                </nav>
            </aside>
            <div
                className={clsx(styles.overlay, mobileOpen && styles.overlayVisible)}
                aria-hidden="true"
                onClick={() => setMobileNavOpen(false)}
            />
        </>
    );
}
