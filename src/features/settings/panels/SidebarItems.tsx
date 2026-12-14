import { GripVertical } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SIDEBAR_VISIBILITY, type SidebarItemId, type SidebarShowSetting } from '@/app/shell/sidebarLayout';
import { useSettingState } from '@/stores/settings';
import { literal, useLabel } from '../label';
import type { Label } from '../types';
import {
    moveItem,
    type SortableHandleProps,
    type SortableItemProps,
    SortableList,
    Switch,
    useSortableItem,
} from '@/ui';
import styles from './Panels.module.css';

const LABELS: Record<SidebarItemId, Label> = {
    'sidebar-nav-home': 'common.nouns.home',
    'sidebar-nav-library': 'common.nouns.library',
    'sidebar-nav-recent': 'settings.interface.sidebarItems.items.recent',
    'sidebar-nav-unreleased': 'settings.interface.sidebarItems.items.unreleased',
    'sidebar-nav-donate': 'settings.interface.sidebarItems.items.donate',
    'sidebar-nav-settings': 'common.nouns.settings',
    'sidebar-nav-about-bottom': 'settings.interface.sidebarItems.items.about',
    'sidebar-nav-discordbtn': literal('Discord'),
    'sidebar-nav-party': 'settings.interface.sidebarItems.items.parties',
    'sidebar-nav-githubbtn': literal('GitHub'),
};

const isItem = (id: string): id is SidebarItemId => Object.hasOwn(LABELS, id);

function VisibilitySwitch({ label, setting }: { label: string; setting: SidebarShowSetting }) {
    const { t } = useTranslation();
    const [shown, setShown] = useSettingState(setting);
    return (
        <Switch
            size="sm"
            checked={shown}
            onCheckedChange={setShown}
            label={t('settings.interface.sidebarItems.show', { label })}
        />
    );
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
    const { t } = useTranslation();
    const translate = useLabel();
    const label = translate(LABELS[id]);
    const setting = SIDEBAR_VISIBILITY[id];
    return (
        <li className={styles.sortItem} {...itemProps}>
            <button
                type="button"
                className={styles.handle}
                aria-label={t('settings.interface.sidebarItems.move', { label })}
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
    const { t } = useTranslation();
    const [order, setOrder] = useSettingState('sidebarOrder');
    const ids = order.filter(isItem);

    return (
        <div className={styles.stack}>
            <div>
                <div className={styles.label}>{t('settings.interface.sidebarItems.label')}</div>
                <div className={styles.hint}>{t('settings.interface.sidebarItems.description')}</div>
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
