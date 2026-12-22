import { create } from 'zustand';
import { desktopMini, isDesktop } from '@/engine/desktop';

interface DocumentPictureInPicture extends EventTarget {
    window: Window | null;
    requestWindow(options?: { width?: number; height?: number }): Promise<Window>;
}

const api = (): DocumentPictureInPicture | undefined =>
    typeof window === 'undefined'
        ? undefined
        : (window as Window & { documentPictureInPicture?: DocumentPictureInPicture }).documentPictureInPicture;

export const miniplayerSupported = (): boolean => isDesktop() || (api() !== undefined && window.top === window);

export const useMiniplayer = create<{ win: Window | null; native: boolean }>()(() => ({ win: null, native: false }));

const HTML_ATTRS = ['class', 'style', 'lang', 'dir'];

const syncRoot = (target: Document) => {
    const source = document.documentElement;
    for (const name of HTML_ATTRS) {
        const value = source.getAttribute(name);
        if (value === null) target.documentElement.removeAttribute(name);
        else target.documentElement.setAttribute(name, value);
    }
    for (const attr of Array.from(source.attributes))
        if (attr.name.startsWith('data-')) target.documentElement.setAttribute(attr.name, attr.value);
};

const cloneSheet = (target: Document, node: Element): Element | null => {
    if (node instanceof HTMLStyleElement) return target.importNode(node, true);
    if (node instanceof HTMLLinkElement && node.rel === 'stylesheet') {
        const link = target.createElement('link');
        link.rel = 'stylesheet';
        link.href = node.href;
        if (node.media) link.media = node.media;
        return link;
    }
    return null;
};

const mirrorDocument = (target: Document): (() => void) => {
    const base = target.createElement('base');
    base.href = location.href;
    target.head.append(base);
    const copies = new Map<Node, Element>();
    const add = (node: Node) => {
        if (!(node instanceof Element) || copies.has(node)) return;
        const copy = cloneSheet(target, node);
        if (!copy) return;
        copies.set(node, copy);
        target.head.append(copy);
    };
    document.head.querySelectorAll('style, link[rel="stylesheet"]').forEach(add);
    syncRoot(target);
    const headObserver = new MutationObserver((records) => {
        for (const record of records) {
            record.addedNodes.forEach(add);
            record.removedNodes.forEach((node) => {
                copies.get(node)?.remove();
                copies.delete(node);
            });
            if (record.type === 'characterData' || record.target instanceof HTMLStyleElement) {
                const style = record.target instanceof HTMLStyleElement ? record.target : record.target.parentNode;
                const copy = style && copies.get(style);
                if (copy && style) copy.textContent = style.textContent;
            }
        }
    });
    headObserver.observe(document.head, { childList: true, subtree: true, characterData: true });
    const rootObserver = new MutationObserver(() => syncRoot(target));
    rootObserver.observe(document.documentElement, { attributes: true });
    return () => {
        headObserver.disconnect();
        rootObserver.disconnect();
    };
};

export const closeMiniplayer = () => {
    const { win, native } = useMiniplayer.getState();
    if (native) void desktopMini(false);
    else win?.close();
    useMiniplayer.setState({ win: null, native: false });
};

export const openMiniplayer = async (): Promise<void> => {
    if (isDesktop()) {
        if (await desktopMini(true)) useMiniplayer.setState({ win: window, native: true });
        return;
    }
    const pip = api();
    if (!pip) return;
    if (pip.window) {
        pip.window.focus();
        return;
    }
    const win = await pip.requestWindow({ width: 320, height: 320 });
    const stop = mirrorDocument(win.document);
    win.document.body.dataset.miniplayer = '';
    win.addEventListener(
        'pagehide',
        () => {
            stop();
            if (useMiniplayer.getState().win === win) useMiniplayer.setState({ win: null });
        },
        { once: true }
    );
    useMiniplayer.setState({ win, native: false });
};

export const toggleMiniplayer = () => (useMiniplayer.getState().win ? closeMiniplayer() : void openMiniplayer());

export const setMiniplayerTitle = (win: Window, title: string) => {
    win.document.title = title;
};
