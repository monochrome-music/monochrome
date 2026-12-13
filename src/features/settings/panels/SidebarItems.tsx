import { GripVertical } from 'lucide-react';
import { SIDEBAR_VISIBILITY, type SidebarItemId, type SidebarShowSetting } from '@/app/shell/sidebarLayout';
import { useSettingState } from '@/stores/settings';
import { Switch, useSortable } from '@/ui';
import styles from './Panels.module.css';

const LABELS: Record<SidebarItemId, string> = {
    'sidebar-nav-home': 'Home',
    'sidebar-nav-library': 'Library',
    'sidebar-nav-recent': 'Recent',
    'sidebar-nav-unreleased': 'Unreleased',
    'sidebar-nav-donate': 'Donate',
    'sidebar-nav-settings': 'Settings',
    'sidebar-nav-about-bottom': 'About',
    'sidebar-nav-discordbtn': 'Discord',
    'sidebar-nav-party': 'Parties',
    'sidebar-nav-githubbtn': 'GitHub',
};

const isItem = (id: string): id is SidebarItemId => Object.hasOwn(LABELS, id);

function VisibilitySwitch({ label, setting }: { label: string; setting: SidebarShowSetting }) {
    const [shown, setShown] = useSettingState(setting);
    return <Switch size="sm" checked={shown} onCheckedChange={setShown} label={`Show ${label} in Sidebar`} />;
}

export function SidebarItems() {
    const [order, setOrder] = useSettingState('sidebarOrder');
    const ids = order.filter(isItem);
    const sortable = useSortable((from, to) => {
        const next = [...ids];
        const [moved] = next.splice(from, 1);
        if (moved) next.splice(to, 0, moved);
        setOrder(next);
    });

    return (
        <div className={styles.stack}>
            <div>
                <div className={styles.label}>Sidebar Items</div>
                <div className={styles.hint}>Choose which links show in the sidebar and drag to reorder them</div>
            </div>
            <ul className={styles.sortList}>
                {ids.map((id, index) => {
                    const label = LABELS[id];
                    const setting = SIDEBAR_VISIBILITY[id];
                    return (
                        <li key={id} className={styles.sortItem} {...sortable.itemProps(index)}>
                            <button
                                type="button"
                                className={styles.handle}
                                aria-label={`Move ${label} (Alt + arrow keys)`}
                                {...sortable.handleProps(index, ids.length)}
                            >
                                <GripVertical />
                            </button>
                            <span className={styles.grow}>{label}</span>
                            {setting ? (
                                <VisibilitySwitch label={label} setting={setting} />
                            ) : (
                                <Switch size="sm" checked disabled label={label} />
                            )}
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
