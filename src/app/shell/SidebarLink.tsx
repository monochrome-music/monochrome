import clsx from 'clsx';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'wouter';
import { BrandIcon } from '@/ui/display/BrandIcon';
import type { NavItem } from './navItems';
import styles from './Sidebar.module.css';

function isActive(location: string, href: string) {
    return href === '/' ? location === '/' : location === href || location.startsWith(`${href}/`);
}

interface SidebarLinkProps {
    item: NavItem;
    collapsed: boolean;
    children?: ReactNode;
}

export function SidebarLink({ item, collapsed, children }: SidebarLinkProps) {
    const { t } = useTranslation();
    const [location] = useLocation();
    const { icon: Icon } = item;
    const label = typeof item.label === 'string' ? t(item.label) : item.label.brand;
    const content = (
        <>
            {'path' in Icon ? <BrandIcon icon={Icon} className={styles.icon} /> : <Icon className={styles.icon} />}
            <span className={styles.label}>{label}</span>
            {children}
        </>
    );
    const title = collapsed ? label : undefined;

    if (item.external) {
        return (
            <a href={item.href} className={styles.link} target="_blank" rel="noreferrer" title={title}>
                {content}
            </a>
        );
    }
    const active = isActive(location, item.href);
    return (
        <Link
            href={item.href}
            className={clsx(styles.link, children && styles.withExtra, active && styles.active)}
            aria-current={active ? 'page' : undefined}
            title={title}
        >
            {content}
        </Link>
    );
}
