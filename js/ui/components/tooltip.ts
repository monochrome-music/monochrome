import { keyboardShortcuts } from '../../storage/layout.js';
import type { ShortcutBinding } from '../../shortcutKeys.ts';
import { applyAccessibleDefaults, resolveTooltipMeta, type TooltipMeta } from './tooltipsCatalog.ts';

const TOOLTIP_ID = 'mono-tooltip';
const HOVER_DELAY_MS = 450;
const SIDEBAR_NAV_LINK = '.sidebar-nav .nav-item a';
const ICON_CONTROL = ':is(button, a, [role="button"]):is([aria-label], [aria-labelledby])';
const TRUNCATED_TEXT =
    '.card-title a, .card-subtitle, .track-title, .track-item-details .artist, .now-playing-bar .artist, .now-playing-bar .album, .pinned-item-name';
const TARGET_SELECTOR = `[data-tooltip], ${ICON_CONTROL}, ${SIDEBAR_NAV_LINK}, ${TRUNCATED_TEXT}`;

let initialized = false;

const normalize = (value: string | null | undefined): string => value?.replace(/\s+/g, ' ').trim() ?? '';

const getShortcut = (action: string): ShortcutBinding | null =>
    (keyboardShortcuts.getShortcutForAction(action) as ShortcutBinding | undefined) ?? null;

function convertNativeTitle(el: Element): void {
    if (el.matches('iframe') || el.closest('svg')) return;
    const title = normalize(el.getAttribute('title'));
    el.removeAttribute('title');
    if (!title) return;
    el.setAttribute('data-tooltip', title);
    if (
        el.matches('button, a, input, select, textarea, [role="button"]') &&
        !el.matches('[aria-label], [aria-labelledby]') &&
        !normalize(el.textContent)
    ) {
        el.setAttribute('aria-label', title);
    }
}

function accessibleName(target: HTMLElement): string {
    const labelIds = normalize(target.getAttribute('aria-labelledby'));
    const referencedText = labelIds
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent)
        .join(' ');
    return normalize(referencedText) || normalize(target.getAttribute('aria-label')) || normalize(target.textContent);
}

function getStructuredContent(target: HTMLElement): TooltipMeta | null {
    if (target.matches(TRUNCATED_TEXT) && !target.dataset.tooltip) {
        const textEl = target.matches('.track-play-btn') ? (target.querySelector('span') ?? target) : target;
        if (textEl.scrollWidth > textEl.clientWidth) {
            const title = normalize(textEl.textContent);
            return title ? { title } : null;
        }
        return null;
    }

    if (target.matches(SIDEBAR_NAV_LINK) && !target.dataset.tooltip) {
        if (!document.body.classList.contains('sidebar-collapsed')) return null;
        return resolveTooltipMeta(target, getShortcut);
    }

    if (target.dataset.tooltip) {
        return resolveTooltipMeta(target, getShortcut);
    }

    if (target.matches(ICON_CONTROL) && target.querySelector('svg, img') && !normalize(target.textContent)) {
        return resolveTooltipMeta(target, getShortcut);
    }

    return null;
}

function renderTooltipContent(tip: HTMLElement, meta: TooltipMeta): void {
    const titleEl = document.createElement('span');
    titleEl.className = 'mono-tooltip-title';
    titleEl.textContent = meta.title;

    if (meta.shortcutKeys?.length) {
        const shortcutEl = document.createElement('span');
        shortcutEl.className = 'mono-tooltip-shortcut';
        for (const key of meta.shortcutKeys) {
            const kbd = document.createElement('kbd');
            kbd.textContent = key;
            shortcutEl.append(kbd);
        }
        tip.replaceChildren(titleEl, shortcutEl);
    } else {
        tip.replaceChildren(titleEl);
    }

    tip.setAttribute('aria-label', meta.title);
}

function signatureOf(meta: TooltipMeta | null): string {
    if (!meta) return '';
    return `${meta.title}|${(meta.shortcutKeys || []).join('+')}`;
}

function positionTooltip(target: HTMLElement, tip: HTMLElement): void {
    const rect = target.getBoundingClientRect();
    const { width, height } = tip.getBoundingClientRect();
    const inset = 8;
    const offset = 8;
    const canPlaceAbove = rect.top - height - offset >= inset;
    const rawTop = canPlaceAbove ? rect.top - height - offset : rect.bottom + offset;
    const anchorCenter = rect.left + rect.width / 2;
    const rawLeft = anchorCenter - width / 2;
    const x = Math.round(Math.max(inset, Math.min(rawLeft, window.innerWidth - width - inset)));
    const y = Math.round(Math.max(inset, Math.min(rawTop, window.innerHeight - height - inset)));
    const edge = Math.min(12, Math.floor(width / 2));
    const arrowX = Math.round(Math.max(edge, Math.min(width - edge, anchorCenter - x)));

    tip.dataset.placement = canPlaceAbove ? 'top' : 'bottom';
    tip.style.setProperty('--tip-x', `${x}px`);
    tip.style.setProperty('--tip-y', `${y}px`);
    tip.style.setProperty('--arrow-x', `${arrowX}px`);
}

export function initTooltips(): void {
    if (initialized) return;
    initialized = true;

    document.querySelectorAll('[title]').forEach(convertNativeTitle);
    applyAccessibleDefaults(document, getShortcut);

    const tip = document.createElement('div');
    tip.id = TOOLTIP_ID;
    tip.className = 'mono-tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.setAttribute('aria-hidden', 'true');
    document.body.append(tip);

    let active: HTMLElement | null = null;
    let activeSignature = '';
    let hovered: HTMLElement | null = null;
    let focused: HTMLElement | null = null;
    let hoverTimer: ReturnType<typeof setTimeout> | undefined;

    function hide(): void {
        if (active) {
            const descriptions = normalize(active.getAttribute('aria-describedby'))
                .split(' ')
                .filter((id) => id && id !== TOOLTIP_ID);
            if (descriptions.length) active.setAttribute('aria-describedby', descriptions.join(' '));
            else active.removeAttribute('aria-describedby');
        }
        active = null;
        activeSignature = '';
        delete tip.dataset.open;
        tip.setAttribute('aria-hidden', 'true');
        tip.removeAttribute('aria-label');
    }

    function show(target: HTMLElement): void {
        const meta = getStructuredContent(target);
        if (!meta?.title || !target.isConnected || !target.checkVisibility()) return;
        if (active !== target) hide();
        active = target;
        activeSignature = signatureOf(meta);
        renderTooltipContent(tip, meta);
        positionTooltip(target, tip);
        tip.dataset.open = '';
        tip.removeAttribute('aria-hidden');

        const descriptions = normalize(target.getAttribute('aria-describedby'));
        const hasExtra =
            Boolean(meta.shortcutKeys?.length) || accessibleName(target).toLowerCase() !== meta.title.toLowerCase();
        if (hasExtra && !descriptions.split(' ').includes(TOOLTIP_ID)) {
            target.setAttribute('aria-describedby', [descriptions, TOOLTIP_ID].filter(Boolean).join(' '));
        }
    }

    new MutationObserver((mutations) => {
        let addedNodesFound = false;
        for (const mutation of mutations) {
            if (
                mutation.type === 'attributes' &&
                mutation.attributeName === 'title' &&
                mutation.target instanceof Element &&
                mutation.target.hasAttribute('title')
            ) {
                convertNativeTitle(mutation.target);
            }
            for (const node of mutation.addedNodes) {
                if (!(node instanceof Element)) continue;
                addedNodesFound = true;
                if (node.hasAttribute('title')) convertNativeTitle(node);
                node.querySelectorAll('[title]').forEach(convertNativeTitle);
                applyAccessibleDefaults(node, getShortcut);
            }
        }
        if (addedNodesFound && active && !active.isConnected) hide();
        if (!active) return;
        const meta = getStructuredContent(active);
        if (!active.isConnected || !active.checkVisibility() || !meta?.title) hide();
        else if (signatureOf(meta) !== activeSignature) show(active);
    }).observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['title', 'data-tooltip', 'aria-label', 'class', 'hidden'],
    });

    function resolveTarget(node: EventTarget | null): HTMLElement | null {
        if (!(node instanceof Element)) return null;
        let candidate = node.closest<HTMLElement>(TARGET_SELECTOR);
        while (candidate) {
            if (getStructuredContent(candidate)?.title) return candidate;
            candidate = candidate.parentElement?.closest<HTMLElement>(TARGET_SELECTOR) ?? null;
        }
        return null;
    }

    document.addEventListener('pointerover', (event) => {
        if (event.pointerType === 'touch' || tip.contains(event.target as Node)) return;
        const target = resolveTarget(event.target);
        if (!target || hovered === target) return;
        clearTimeout(hoverTimer);
        hovered = target;
        hoverTimer = setTimeout(() => show(target), HOVER_DELAY_MS);
    });

    document.addEventListener('pointerout', (event) => {
        if (!hovered || !(event.target instanceof Node)) return;
        if (!hovered.contains(event.target) && !tip.contains(event.target)) return;
        if (
            event.relatedTarget instanceof Node &&
            (hovered.contains(event.relatedTarget) || tip.contains(event.relatedTarget))
        )
            return;
        clearTimeout(hoverTimer);
        const previous = hovered;
        hovered = null;
        if (active === previous && focused !== previous) hide();
    });

    document.addEventListener('focusin', (event) => {
        const target = resolveTarget(event.target);
        if (target && event.target instanceof Element && event.target.matches(':focus-visible')) {
            clearTimeout(hoverTimer);
            focused = target;
            show(target);
        }
    });

    document.addEventListener('focusout', () => {
        if (active === focused && active !== hovered) hide();
        focused = null;
    });

    document.addEventListener(
        'keydown',
        (event) => {
            if (event.key !== 'Escape' || !active) return;
            hide();
            clearTimeout(hoverTimer);
        },
        true
    );
    document.addEventListener(
        'pointerdown',
        () => {
            hide();
            clearTimeout(hoverTimer);
        },
        true
    );
    document.addEventListener(
        'click',
        () => {
            hide();
            clearTimeout(hoverTimer);
        },
        true
    );
    window.addEventListener('resize', () => {
        if (active) positionTooltip(active, tip);
    });
    document.addEventListener(
        'scroll',
        () => {
            if (active) positionTooltip(active, tip);
        },
        true
    );
}
