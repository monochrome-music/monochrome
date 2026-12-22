import clsx from 'clsx';
import { Ellipsis } from 'lucide-react';
import { animate, m, useMotionValue, useTransform } from 'motion/react';
import {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type MouseEvent as ReactMouseEvent,
    type PointerEvent as ReactPointerEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'wouter';
import type { PinnedItem } from '@/engine/types';
import { hapticLight } from '@/lib/haptics';
import { useLibrary } from '@/stores/library';
import { useSetting } from '@/stores/settings';
import { Cover } from '@/ui';
import { BrandIcon } from '@/ui/display/BrandIcon';
import { useLayer } from '@/ui/overlay/useLayer';
import styles from './MobileNav.module.css';
import { PRIMARY_NAV, SECONDARY_NAV, type NavItem } from './navItems';
import { arrangeByOrder, SIDEBAR_VISIBILITY, type SidebarShowSetting } from './sidebarLayout';
import { useCovers } from '@/stores/customCovers';

const BAR_SLOTS = 4;
const SPRING = { type: 'spring', stiffness: 420, damping: 40, mass: 0.9 } as const;
const SLOP = 6;
const FLICK = 450;
const SAMPLE_MS = 90;

interface DragState {
    id: number;
    startX: number;
    startY: number;
    offset: number;
    active: boolean;
    fromBar: boolean;
    samples: { y: number; t: number }[];
}

const capture = (element: Element, pointerId: number): boolean => {
    try {
        element.setPointerCapture(pointerId);
        return true;
    } catch {
        return false;
    }
};

const isActive = (location: string, href: string) =>
    href === '/' ? location === '/' : location === href || location.startsWith(`${href}/`);

const useVisibility = (): Record<SidebarShowSetting, boolean> => ({
    sidebarShowHome: useSetting('sidebarShowHome'),
    sidebarShowLibrary: useSetting('sidebarShowLibrary'),
    sidebarShowRecent: useSetting('sidebarShowRecent'),
    sidebarShowUnreleased: useSetting('sidebarShowUnreleased'),
    sidebarShowDonate: useSetting('sidebarShowDonate'),
    sidebarShowAbout: useSetting('sidebarShowAbout'),
    sidebarShowDiscord: useSetting('sidebarShowDiscord'),
    sidebarShowParty: useSetting('sidebarShowParty'),
    sidebarShowGithub: useSetting('sidebarShowGithub'),
});

const useNavGroups = () => {
    const order = useSetting('sidebarOrder');
    const visible = useVisibility();
    const shown = (items: readonly NavItem[]) =>
        arrangeByOrder(items, order).filter((item) => {
            const setting = item.id ? SIDEBAR_VISIBILITY[item.id] : null;
            return !setting || visible[setting];
        });
    const primary = shown(PRIMARY_NAV);
    return { bar: primary.slice(0, BAR_SLOTS), more: [...primary.slice(BAR_SLOTS), ...shown(SECONDARY_NAV)] };
};

function NavIcon({ item, className }: { item: NavItem; className?: string }) {
    const { icon: Icon } = item;
    return 'path' in Icon ? <BrandIcon icon={Icon} className={className} /> : <Icon className={className} />;
}

function useLabel() {
    const { t } = useTranslation();
    return (item: NavItem) => (typeof item.label === 'string' ? t(item.label) : item.label.brand);
}

function Tile({ item, active }: { item: NavItem; active: boolean }) {
    const label = useLabel()(item);
    const content = (
        <>
            <span className={styles.tileIcon}>
                <NavIcon item={item} />
            </span>
            <span className={styles.tileLabel}>{label}</span>
        </>
    );
    if (item.external) {
        return (
            <a href={item.href} className={styles.tile} target="_blank" rel="noreferrer">
                {content}
            </a>
        );
    }
    return (
        <Link
            href={item.href}
            className={clsx(styles.tile, active && styles.tileActive)}
            aria-current={active ? 'page' : undefined}
        >
            {content}
        </Link>
    );
}

function PinnedRow({ item, active }: { item: PinnedItem; active: boolean }) {
    const covers = useCovers();
    const collage =
        !item.cover && item.type === 'user-playlist' ? item.images.map((image) => covers.cover(image, 80)) : [];
    return (
        <Link
            href={item.href}
            className={clsx(styles.pinnedRow, active && styles.tileActive)}
            aria-current={active ? 'page' : undefined}
        >
            <span className={clsx(styles.pinnedCover, item.type === 'artist' && styles.round)}>
                <Cover
                    src={item.type === 'album' ? covers.album(item, 80) : covers.cover(item.cover, 80)}
                    collage={collage}
                    round={item.type === 'artist'}
                />
            </span>
            <span className={styles.pinnedName}>{item.name}</span>
        </Link>
    );
}

export function MobileNav() {
    const { t } = useTranslation();
    const label = useLabel();
    const [location] = useLocation();
    const [open, setOpen] = useState(false);
    const pinned = useLibrary((state) => state.pinned);
    const { bar, more } = useNavGroups();

    const sheetRef = useRef<HTMLDivElement>(null);
    const barRef = useRef<HTMLElement>(null);
    const travel = useRef(0);
    const target = useRef(false);
    const drag = useRef<DragState | null>(null);
    const suppressClick = useRef(false);
    const y = useMotionValue(10_000);
    const progress = useTransform(y, (value) =>
        travel.current ? Math.min(1, Math.max(0, 1 - value / travel.current)) : 0
    );
    const visibility = useTransform(progress, (value) => (value > 0.001 ? 'visible' : 'hidden'));

    const moreActive = more.some((item) => !item.external && isActive(location, item.href));
    const pinnedActive = pinned.some((item) => item.href === location);

    useLayoutEffect(() => {
        const sheet = sheetRef.current;
        const strip = barRef.current;
        if (!sheet || !strip) return;
        const measure = () => {
            travel.current = sheet.offsetHeight + strip.offsetHeight + 16;
            if (!target.current && !drag.current?.active) y.set(travel.current);
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(sheet);
        observer.observe(strip);
        return () => observer.disconnect();
    }, [y]);

    const settle = (next: boolean, velocity = 0) => {
        target.current = next;
        void animate(y, next ? 0 : travel.current, { ...SPRING, velocity });
        if (next !== open) hapticLight();
        setOpen(next);
    };

    useEffect(() => {
        if (target.current === open) return;
        target.current = open;
        void animate(y, open ? 0 : travel.current, SPRING);
    }, [open, y]);

    const [seenLocation, setSeenLocation] = useState(location);
    if (seenLocation !== location) {
        setSeenLocation(location);
        setOpen(false);
    }
    useLayer(open, () => setOpen(false));

    const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
        const fromBar = event.currentTarget === barRef.current;
        suppressClick.current = false;
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (!fromBar && (event.target as Element).closest('[data-scroll]')?.scrollTop) return;
        drag.current = {
            id: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            offset: y.get(),
            active: false,
            fromBar,
            samples: [{ y: event.clientY, t: event.timeStamp }],
        };
    };

    const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
        const state = drag.current;
        if (!state || state.id !== event.pointerId) return;
        const dy = event.clientY - state.startY;
        const dx = event.clientX - state.startX;
        if (!state.active) {
            if (Math.abs(dx) > SLOP * 2 && Math.abs(dx) > Math.abs(dy)) drag.current = null;
            if (Math.abs(dy) < SLOP || Math.abs(dy) < Math.abs(dx)) return;
            if (state.fromBar && dy > 0 && !target.current) {
                drag.current = null;
                return;
            }
            state.active = true;
            state.startY = event.clientY;
            y.stop();
            state.offset = y.get();
            capture(event.currentTarget, event.pointerId);
        }
        let next = state.offset + event.clientY - state.startY;
        if (next < 0) next = -Math.sqrt(-next) * 3;
        y.set(Math.min(travel.current, next));
        state.samples.push({ y: event.clientY, t: event.timeStamp });
        while (state.samples.length > 2 && event.timeStamp - (state.samples[0]?.t ?? 0) > SAMPLE_MS) {
            state.samples.shift();
        }
    };

    const onPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
        const state = drag.current;
        if (!state || state.id !== event.pointerId) return;
        drag.current = null;
        if (!state.active) return;
        suppressClick.current = true;
        const first = state.samples[0];
        const last = state.samples[state.samples.length - 1];
        const elapsed = first && last ? last.t - first.t : 0;
        const velocity = first && last && elapsed > 0 ? ((last.y - first.y) / elapsed) * 1000 : 0;
        const next = velocity < -FLICK ? true : velocity > FLICK ? false : y.get() < travel.current / 2;
        settle(next, velocity);
    };

    const onPointerCancel = (event: ReactPointerEvent<HTMLElement>) => {
        const state = drag.current;
        if (!state || state.id !== event.pointerId) return;
        drag.current = null;
        if (state.active) settle(y.get() < travel.current / 2);
    };

    const onClickCapture = (event: ReactMouseEvent) => {
        if (!suppressClick.current) return;
        suppressClick.current = false;
        event.preventDefault();
        event.stopPropagation();
    };

    return (
        <div className={styles.root}>
            <m.div
                className={styles.backdrop}
                style={{ opacity: progress, visibility }}
                aria-hidden="true"
                onClick={() => settle(false)}
            />
            <m.div
                ref={sheetRef}
                className={styles.sheet}
                style={{ y, visibility }}
                role="dialog"
                aria-modal="true"
                aria-label={t('shell.sidebar.more')}
                inert={!open}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerCancel}
                onClickCapture={onClickCapture}
            >
                <div className={styles.handle} aria-hidden="true" />
                {more.length > 0 && (
                    <nav className={styles.grid} aria-label={t('shell.sidebar.more')}>
                        {more.map((item) => (
                            <Tile
                                key={item.href}
                                item={item}
                                active={!item.external && isActive(location, item.href)}
                            />
                        ))}
                    </nav>
                )}
                {pinned.length > 0 && (
                    <nav className={styles.pinned} aria-label={t('shell.sidebar.pinned')}>
                        <h4 className={styles.pinnedHeader}>{t('shell.sidebar.pinned')}</h4>
                        <div className={styles.pinnedList} data-scroll>
                            {pinned.map((item) => (
                                <PinnedRow
                                    key={`${item.type}:${item.id}`}
                                    item={item}
                                    active={item.href === location}
                                />
                            ))}
                        </div>
                    </nav>
                )}
            </m.div>
            <nav
                ref={barRef}
                className={styles.bar}
                aria-label={t('shell.sidebar.label')}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerCancel}
                onClickCapture={onClickCapture}
            >
                {bar.map((item) => {
                    const active = !open && isActive(location, item.href);
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={clsx(styles.tab, active && styles.tabActive)}
                            aria-current={active ? 'page' : undefined}
                        >
                            <span className={styles.tabIcon}>
                                <NavIcon item={item} />
                            </span>
                            <span className={styles.tabLabel}>{label(item)}</span>
                        </Link>
                    );
                })}
                <button
                    type="button"
                    className={clsx(styles.tab, (open || moreActive || pinnedActive) && styles.tabActive)}
                    aria-expanded={open}
                    aria-haspopup="dialog"
                    onClick={() => settle(!open)}
                >
                    <span className={styles.tabIcon}>
                        <Ellipsis />
                    </span>
                    <span className={styles.tabLabel}>{t('shell.sidebar.more')}</span>
                </button>
            </nav>
        </div>
    );
}
