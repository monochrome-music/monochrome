import { GripVertical } from 'lucide-react';
import { SIDEBAR_VISIBILITY, type SidebarItemId, type SidebarShowSetting } from '@/app/shell/sidebarLayout';
import { useSettingState } from '@/stores/settings';
import {
    moveItem,
    type SortableHandleProps,
    type SortableItemProps,
    SortableList,
    Switch,
    useSortableItem,
} from '@/ui';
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

function SortableSidebarItem({ id }: { id: SidebarItemId }) {
    const { itemProps, handleProps } = useSortableItem(id);
    return <SidebarItemRow id={id} itemProps={itemProps} handleProps={handleProps} />;
}

function SidebarItemRow({
    id,
    itemProps,
    handleProps,
}: {
    id: SidebarItemId;
    itemProps?: SortableItemProps;
    handleProps?: SortableHandleProps;
}) {
    const label = LABELS[id];
    const setting = SIDEBAR_VISIBILITY[id];
    return (
        <li className={styles.sortItem} {...itemProps}>
            <button
                type="button"
                className={styles.handle}
                aria-label={`Move ${label} (Alt + arrow keys)`}
                {...handleProps}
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
}

export function SidebarItems() {
    const [order, setOrder] = useSettingState('sidebarOrder');
    const ids = order.filter(isItem);

    return (
        <div className={styles.stack}>
            <div>
                <div className={styles.label}>Sidebar Items</div>
                <div className={styles.hint}>Choose which links show in the sidebar and drag to reorder them</div>
            </div>
            <SortableList
                items={ids}
                onReorder={(from, to) => setOrder(moveItem(ids, from, to))}
                renderOverlay={(index) => {
                    const id = ids[index];
                    return (
                        id && (
                            <ul className={styles.sortList}>
                                <SidebarItemRow id={id} />
                            </ul>
                        )
                    );
                }}
                overlayClassName={styles.sortOverlay}
            >
                <ul className={styles.sortList}>
                    {ids.map((id) => (
                        <SortableSidebarItem key={id} id={id} />
                    ))}
                </ul>
            </SortableList>
        </div>
    );
}
