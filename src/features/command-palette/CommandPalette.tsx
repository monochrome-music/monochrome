import clsx from 'clsx';
import { Search } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import { ShortcutsModal } from '@/features/settings/panels/ShortcutsModal';
import { Cover, Kbd, Modal, Spinner } from '@/ui';
import styles from './CommandPalette.module.css';
import { usePalette } from './paletteStore';
import { usePaletteResults, type PaletteItem } from './usePaletteResults';

const KEYS = { up: '↑', down: '↓', enter: 'Enter', escape: 'Esc' } as const;

const groupItems = (items: readonly PaletteItem[]) => {
    const groups = new Map<string, PaletteItem[]>();
    for (const item of items) groups.set(item.group, [...(groups.get(item.group) ?? []), item]);
    return [...groups];
};

interface PaletteOptionProps {
    id: string;
    item: PaletteItem;
    active: boolean;
    onHover: () => void;
    onRun: () => void;
}

function PaletteOption({ id, item, active, onHover, onRun }: PaletteOptionProps) {
    return (
        <div
            id={id}
            role="option"
            aria-selected={active}
            className={clsx(styles.item, active && styles.active)}
            onMouseMove={onHover}
            onClick={onRun}
        >
            {item.cover !== undefined ? (
                <Cover src={item.cover} size="xs" round={item.round} />
            ) : (
                <span className={styles.icon}>{item.icon}</span>
            )}
            <span className={styles.label}>
                {item.label}
                {item.detail && <span className={styles.detail}>{item.detail}</span>}
            </span>
            {item.hint && <Kbd>{item.hint}</Kbd>}
        </div>
    );
}

interface PaletteGroupProps {
    group: string;
    items: PaletteItem[];
    indexOf: (item: PaletteItem) => number;
    active: number;
    listId: string;
    onSelect: (index: number) => void;
    onRun: (item: PaletteItem) => void;
}

function PaletteGroup({ group, items, indexOf, active, listId, onSelect, onRun }: PaletteGroupProps) {
    return (
        <div role="group" aria-label={group}>
            <div className={styles.group}>{group}</div>
            {items.map((item) => {
                const index = indexOf(item);
                return (
                    <PaletteOption
                        key={item.id}
                        id={`${listId}-${item.id}`}
                        item={item}
                        active={index === active}
                        onHover={() => index !== active && onSelect(index)}
                        onRun={() => onRun(item)}
                    />
                );
            })}
        </div>
    );
}

function PaletteFooter() {
    const { t } = useTranslation();
    return (
        <footer className={styles.footer}>
            <span>
                <Kbd>{KEYS.up}</Kbd>
                <Kbd>{KEYS.down}</Kbd> {t('shell.palette.footer.navigate')}
            </span>
            <span>
                <Kbd>{KEYS.enter}</Kbd> {t('shell.palette.footer.select')}
            </span>
            <span>
                <Kbd>{KEYS.escape}</Kbd> {t('shell.palette.footer.close')}
            </span>
        </footer>
    );
}

function PaletteBody({ onClose }: { onClose: () => void }) {
    const { t } = useTranslation();
    const [, navigate] = useLocation();
    const [query, setQuery] = useState('');
    const [selected, setSelected] = useState(0);
    const listId = useId();
    const list = useRef<HTMLDivElement>(null);
    const settingsMode = usePalette((state) => state.settingsMode);
    const { items, searching } = usePaletteResults(query, navigate, settingsMode);
    const grouped = groupItems(items);
    const ordered = grouped.flatMap(([, groupItems]) => groupItems);
    const active = Math.min(selected, ordered.length - 1);

    useEffect(() => {
        list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    }, [active]);

    const run = (item: PaletteItem | undefined) => {
        if (!item) return;
        if (item.keepOpen) {
            setQuery('');
            setSelected(0);
        } else onClose();
        item.run();
    };

    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const delta = event.key === 'ArrowDown' ? 1 : -1;
            setSelected((active + delta + ordered.length) % Math.max(ordered.length, 1));
        } else if (event.key === 'Enter') {
            event.preventDefault();
            run(ordered[active]);
        }
    };

    return (
        <>
            <div className={styles.search}>
                <Search />
                <input
                    data-autofocus
                    className={styles.input}
                    placeholder={settingsMode ? t('shell.palette.searchSettings') : t('shell.palette.placeholder')}
                    value={query}
                    role="combobox"
                    aria-expanded="true"
                    aria-controls={listId}
                    aria-activedescendant={ordered[active] ? `${listId}-${ordered[active].id}` : undefined}
                    aria-label={t('shell.palette.label')}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        setSelected(0);
                    }}
                    onKeyDown={onKeyDown}
                />
                {searching && <Spinner size="sm" />}
            </div>
            <div ref={list} id={listId} role="listbox" className={styles.results}>
                {ordered.length === 0 && !searching && <p className={styles.empty}>{t('shell.palette.empty')}</p>}
                {grouped.map(([group, groupItems]) => (
                    <PaletteGroup
                        key={group}
                        group={group}
                        items={groupItems}
                        indexOf={(item) => ordered.indexOf(item)}
                        active={active}
                        listId={listId}
                        onSelect={setSelected}
                        onRun={run}
                    />
                ))}
            </div>
            <PaletteFooter />
        </>
    );
}

export function CommandPalette() {
    const { t } = useTranslation();
    const open = usePalette((state) => state.open);
    const shortcutsOpen = usePalette((state) => state.shortcutsOpen);
    const close = () => usePalette.getState().setOpen(false);
    return (
        <>
            <Modal
                open={open}
                onClose={close}
                label={t('shell.palette.label')}
                size="lg"
                hideClose
                className={styles.palette}
            >
                <PaletteBody onClose={close} />
            </Modal>
            <ShortcutsModal open={shortcutsOpen} onClose={() => usePalette.getState().setShortcutsOpen(false)} />
        </>
    );
}
