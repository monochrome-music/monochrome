import { GripVertical } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LYRICS_PROVIDER_ORDER, LYRICS_PROVIDERS, type LyricsProviderPref } from '@/engine/lyrics/providers';
import {
    moveItem,
    type SortableHandleProps,
    type SortableItemProps,
    SortableList,
    Switch,
    useSortableItem,
} from '@/ui';
import { useDef } from '../useDef';
import styles from './Panels.module.css';

interface RowProps {
    pref: LyricsProviderPref;
    onToggle: (enabled: boolean) => void;
}

function ProviderRow({
    pref,
    onToggle,
    itemProps,
    handleProps,
}: RowProps & { itemProps?: SortableItemProps; handleProps?: SortableHandleProps }) {
    const { t } = useTranslation();
    const label = LYRICS_PROVIDERS[pref.id];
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
            <Switch size="sm" checked={pref.enabled} onCheckedChange={onToggle} label={label} />
        </li>
    );
}

function SortableProviderRow(props: RowProps) {
    const { itemProps, handleProps } = useSortableItem(props.pref.id);
    return <ProviderRow {...props} itemProps={itemProps} handleProps={handleProps} />;
}

export function LyricsProviders() {
    const { t } = useTranslation();
    const [prefs, setPrefs] = useDef(LYRICS_PROVIDER_ORDER);
    const toggle = (id: string, enabled: boolean) =>
        setPrefs(prefs.map((pref) => (pref.id === id ? { ...pref, enabled } : pref)));

    return (
        <div className={styles.stack}>
            <div>
                <div className={styles.label}>{t('settings.interface.lyricsProviders.label')}</div>
                <div className={styles.hint}>{t('settings.interface.lyricsProviders.description')}</div>
            </div>
            <SortableList
                items={prefs.map((pref) => pref.id)}
                onReorder={(from, to) => setPrefs(moveItem(prefs, from, to))}
                renderOverlay={(index) => {
                    const pref = prefs[index];
                    return (
                        pref && (
                            <ul className={styles.sortList}>
                                <ProviderRow pref={pref} onToggle={() => undefined} />
                            </ul>
                        )
                    );
                }}
                overlayClassName={styles.sortOverlay}
            >
                <ul className={styles.sortList}>
                    {prefs.map((pref) => (
                        <SortableProviderRow
                            key={pref.id}
                            pref={pref}
                            onToggle={(enabled) => toggle(pref.id, enabled)}
                        />
                    ))}
                </ul>
            </SortableList>
        </div>
    );
}
