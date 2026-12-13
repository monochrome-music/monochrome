import { SidebarDonateGoal } from '@/features/donate/SidebarDonateGoal';
import { useSetting } from '@/stores/settings';
import type { NavItem } from './navItems';
import styles from './Sidebar.module.css';
import { SidebarLink } from './SidebarLink';
import { arrangeByOrder, SIDEBAR_VISIBILITY, type SidebarShowSetting } from './sidebarLayout';

interface EntryProps {
    item: NavItem;
    collapsed: boolean;
}

function Entry({ item, collapsed }: EntryProps) {
    return (
        <li>
            <SidebarLink item={item} collapsed={collapsed}>
                {item.href === '/donate' && !collapsed && <SidebarDonateGoal />}
            </SidebarLink>
        </li>
    );
}

function ToggleableEntry({ setting, ...props }: EntryProps & { setting: SidebarShowSetting }) {
    return useSetting(setting) ? <Entry {...props} /> : null;
}

export function SidebarNavList({ items, collapsed }: { items: readonly NavItem[]; collapsed: boolean }) {
    const order = useSetting('sidebarOrder');
    return (
        <ul className={styles.list}>
            {arrangeByOrder(items, order).map((item) => {
                const setting = item.id ? SIDEBAR_VISIBILITY[item.id] : null;
                return setting ? (
                    <ToggleableEntry key={item.href} setting={setting} item={item} collapsed={collapsed} />
                ) : (
                    <Entry key={item.href} item={item} collapsed={collapsed} />
                );
            })}
        </ul>
    );
}
