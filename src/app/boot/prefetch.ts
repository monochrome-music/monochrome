import { getAlbum, getArtist } from '@/engine/api/catalog';

const DWELL_MS = 90;
const GAP_MS = 1500;
const MAX_RECENT = 200;
const PAGE = /^\/(album|artist)\/([\w.:~-]+)$/;

const recent = new Set<string>();

const linkPath = (target: EventTarget | null): string | null => {
    const link = target instanceof Element ? target.closest<HTMLAnchorElement>('a[href]') : null;
    const path = link?.getAttribute('href') ?? '';
    return PAGE.test(path) ? path : null;
};

export const prefetchPath = (path: string): void => {
    const [, kind, id] = PAGE.exec(path) ?? [];
    if (!id || recent.has(path)) return;
    if (recent.size >= MAX_RECENT) recent.clear();
    recent.add(path);
    const load: Promise<unknown> = kind === 'album' ? getAlbum(id) : getArtist(id);
    load.catch(() => window.setTimeout(() => recent.delete(path), GAP_MS));
};

const savesData = (): boolean =>
    (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

export const startPrefetch = (): void => {
    let timer = 0;
    let hovered: string | null = null;

    document.addEventListener(
        'pointerover',
        (event) => {
            const path = event.pointerType === 'mouse' ? linkPath(event.target) : null;
            if (path === hovered) return;
            window.clearTimeout(timer);
            hovered = path;
            if (path && !savesData()) timer = window.setTimeout(() => prefetchPath(path), DWELL_MS);
        },
        { passive: true }
    );
    document.addEventListener(
        'pointerdown',
        (event) => {
            const path = event.pointerType === 'mouse' && event.button === 0 ? linkPath(event.target) : null;
            if (path) prefetchPath(path);
        },
        { passive: true, capture: true }
    );
};
